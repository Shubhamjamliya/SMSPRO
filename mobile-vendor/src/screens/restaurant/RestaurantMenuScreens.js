// Web restaurant HubMenu / Inventory / ItemDetailsPage / MenuCategoriesPage: the menu by category
// with in-stock switches, the item form (price, veg / non-veg, photos, packaging charge, prep
// time, order limits; edits go to admin approval like on web) and the restaurant's own
// categories. Not ported: item variants editor and add-ons.
import { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, Switch, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { ImagePlus, Plus, Trash2, X } from "lucide-react-native";
import {
  Card, Chips, EmptyState, Field, Img, ListRow, Loader, Page, Pill, PrimaryButton, Section, SLATE, StatusPill, Text, rupees, toast, useAction, useLoad,
} from "../../components/kit";
import { pickAndUpload } from "../../lib/upload";
import r from "../../api/restaurant";

const idOf = (v) => String(v?._id || v?.id || v || "");

export function RestaurantMenuScreen() {
  const [cat, setCat] = useState("All");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState(null);
  const { data, setData, loading, refreshing, refresh } = useLoad(async () => {
    const [items, cats] = await Promise.all([r.getMenuItems({ limit: 100 }), r.getCategories()]);
    return { items: items?.items || [], categories: cats?.categories || [] };
  });
  const q = search.trim().toLowerCase();
  const items = (data?.items || []).filter((i) => (cat === "All" || idOf(i.categoryId) === cat) && (!q || i.name.toLowerCase().includes(q)));

  const toggle = async (item, isAvailable) => {
    setBusyId(item.id);
    setData((d) => ({ ...d, items: d.items.map((x) => (x.id === item.id ? { ...x, isAvailable } : x)) }));
    try {
      await r.updateFood(item.id, { isAvailable });
    } catch (e) {
      setData((d) => ({ ...d, items: d.items.map((x) => (x.id === item.id ? { ...x, isAvailable: !isAvailable } : x)) }));
      toast.error(e.message || "Could not update the item.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Page
      title="Menu"
      refreshing={refreshing}
      onRefresh={refresh}
      right={<Text style={{ fontWeight: "700", color: SLATE[600] }} onPress={() => router.push("/restaurant/categories")}>Categories</Text>}
      footer={<PrimaryButton title="Add item" left={<Plus size={18} color="#fff" />} onPress={() => router.push("/restaurant/menu/new")} />}
    >
      <Field placeholder="Search dishes" value={search} onChangeText={setSearch} />
      <Chips value={cat} onChange={setCat} options={[{ value: "All", label: "All" }, ...(data?.categories || []).map((c) => ({ value: idOf(c), label: c.name }))]} />
      <View style={{ gap: 10, marginTop: 14 }}>
        {loading && !data ? <Loader /> : items.length === 0 ? <EmptyState title="No dishes" detail="Add items to your menu." /> : items.map((i) => (
          <Card key={i.id} onPress={() => router.push(`/restaurant/menu/${i.id}`)} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
            <Img src={i.image} style={{ width: 56, height: 56, borderRadius: 10 }} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontWeight: "700" }} numberOfLines={2}>
                <Text style={{ color: i.foodType === "Veg" ? "#15803D" : "#B91C1C" }}>● </Text>{i.name}
              </Text>
              <Text style={{ fontSize: 12, color: SLATE[500] }}>{i.categoryName} · {rupees(i.price)}</Text>
              {i.approvalStatus && i.approvalStatus !== "approved" ? <StatusPill status={i.approvalStatus} /> : null}
            </View>
            <Switch value={i.isAvailable !== false} disabled={busyId === i.id} onValueChange={(v) => toggle(i, v)} />
          </Card>
        ))}
      </View>
    </Page>
  );
}

const BLANK = { name: "", description: "", price: "", categoryId: "", foodType: "Veg", images: [], isAvailable: true, preparationTime: "", packaging: false, packagingAmount: "", minQty: "", maxQty: "" };

export function RestaurantItemFormScreen() {
  const { id } = useLocalSearchParams();
  const isNew = !id || id === "new";
  const [f, setF] = useState(BLANK);
  const [busy, run] = useAction();
  const [uploading, runUpload] = useAction();
  const { data, loading } = useLoad(async () => {
    const [cats, items] = await Promise.all([r.getCategories(), isNew ? null : r.getMenuItems({ limit: 100 })]);
    return { categories: cats?.categories || [], item: isNew ? null : (items?.items || []).find((x) => x.id === id) || null };
  }, [id]);

  useEffect(() => {
    const it = data?.item;
    if (!it) return;
    setF({
      name: it.name || "",
      description: it.description || "",
      price: String(it.basePrice ?? it.price ?? ""),
      categoryId: idOf(it.categoryId),
      foodType: it.foodType === "Veg" ? "Veg" : "Non-Veg",
      images: it.images || [],
      isAvailable: it.isAvailable !== false,
      preparationTime: it.preparationTime || "",
      packaging: it.packagingCharge?.isEnabled === true,
      packagingAmount: it.packagingCharge?.amount ? String(it.packagingCharge.amount) : "",
      minQty: it.minOrderQuantity ? String(it.minOrderQuantity) : "",
      maxQty: it.maxOrderQuantity ? String(it.maxOrderQuantity) : "",
    });
  }, [data?.item]);

  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const save = () =>
    run(async () => {
      if (!f.name.trim()) throw new Error("Item name is required.");
      if (!(Number(f.price) > 0)) throw new Error("Enter the price.");
      if (!f.categoryId) throw new Error("Choose a category.");
      if (f.packaging && !(Number(f.packagingAmount) > 0)) throw new Error("Enter the packaging charge.");
      if (f.minQty && f.maxQty && Number(f.maxQty) < Number(f.minQty)) throw new Error("Max quantity can't be below the minimum.");
      const body = {
        name: f.name.trim(),
        description: f.description.trim(),
        price: Number(f.price),
        otherPrice: 0,
        image: f.images[0] || "",
        images: f.images,
        foodType: f.foodType,
        isAvailable: f.isAvailable,
        preparationTime: f.preparationTime || "",
        categoryId: f.categoryId,
        packagingCharge: { isEnabled: f.packaging, amount: f.packaging ? Number(f.packagingAmount) || 0 : 0 },
        ...(f.minQty ? { minOrderQuantity: Number(f.minQty) } : {}),
        ...(f.maxQty ? { maxOrderQuantity: Number(f.maxQty) } : {}),
      };
      await (isNew ? r.createFood(body) : r.updateFood(id, body));
      router.back();
    }, { success: isNew ? "Item added. It goes live after approval." : "Item updated." });

  return (
    <Page title={isNew ? "Add item" : "Edit item"} backTo="/restaurant/menu" footer={<PrimaryButton title="Save" loading={busy} onPress={save} />}>
      {loading && !data ? <Loader /> : (
        <>
          {!isNew && data?.item?.approvalStatus && data.item.approvalStatus !== "approved" ? <StatusPill status={data.item.approvalStatus} /> : null}
          <Field label="Item name *" value={f.name} onChangeText={set("name")} />
          <Field label="Description" value={f.description} onChangeText={set("description")} multiline />
          <Field label="Price (₹) *" value={f.price} onChangeText={(v) => set("price")(v.replace(/[^0-9.]/g, ""))} keyboardType="decimal-pad" />
          <Text style={{ fontSize: 13, fontWeight: "600", color: SLATE[700], marginBottom: 6 }}>Category *</Text>
          <Chips value={f.categoryId} onChange={set("categoryId")} options={(data?.categories || []).map((c) => ({ value: idOf(c), label: c.name }))} style={{ marginBottom: 12 }} />
          <Chips value={f.foodType} onChange={set("foodType")} options={[{ value: "Veg", label: "Veg" }, { value: "Non-Veg", label: "Non-veg" }]} style={{ marginBottom: 12 }} />
          <Text style={{ fontSize: 13, fontWeight: "600", color: SLATE[700], marginBottom: 6 }}>Photos</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
            {f.images.map((src, i) => (
              <View key={src}>
                <Img src={src} style={{ width: 72, height: 72, borderRadius: 10 }} />
                <X size={16} color="#fff" style={{ position: "absolute", top: 4, right: 4, backgroundColor: "rgba(0,0,0,0.6)", borderRadius: 8 }} onPress={() => set("images")(f.images.filter((_, j) => j !== i))} />
              </View>
            ))}
            <Pressable
              disabled={uploading}
              onPress={() => runUpload(async () => set("images")([...f.images, ...(await pickAndUpload("appzeto/restaurant/menu-items", { multiple: true, limit: 4 }))]))}
              style={{ width: 72, height: 72, borderRadius: 10, borderWidth: 1.5, borderStyle: "dashed", borderColor: SLATE[300], alignItems: "center", justifyContent: "center" }}
            >
              <ImagePlus size={22} color={SLATE[500]} />
            </Pressable>
          </View>
          <Field label="Preparation time (e.g. 15 mins)" value={f.preparationTime} onChangeText={set("preparationTime")} />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field label="Min per order" value={f.minQty} onChangeText={(v) => set("minQty")(v.replace(/\D/g, ""))} keyboardType="number-pad" style={{ flex: 1 }} />
            <Field label="Max per order" value={f.maxQty} onChangeText={(v) => set("maxQty")(v.replace(/\D/g, ""))} keyboardType="number-pad" style={{ flex: 1 }} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <Text>Packaging charge</Text>
            <Switch value={f.packaging} onValueChange={set("packaging")} />
          </View>
          {f.packaging ? <Field label="Packaging charge (₹)" value={f.packagingAmount} onChangeText={(v) => set("packagingAmount")(v.replace(/[^0-9.]/g, ""))} keyboardType="decimal-pad" /> : null}
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text>In stock</Text>
            <Switch value={f.isAvailable} onValueChange={set("isAvailable")} />
          </View>
        </>
      )}
    </Page>
  );
}

export function RestaurantCategoriesScreen() {
  const [editing, setEditing] = useState(null);
  const [busy, run] = useAction();
  const { data, loading, refreshing, refresh, reload } = useLoad(async () => (await r.getCategories())?.categories || []);
  const own = useMemo(() => (data || []).filter((c) => c.ownedByRestaurant !== false), [data]);

  const save = () =>
    run(async () => {
      if (!editing.name.trim()) throw new Error("Enter the category name.");
      const body = { name: editing.name.trim(), type: editing.type || "", image: editing.image || "", isActive: editing.isActive !== false, sortOrder: Number(editing.sortOrder) || 0, foodTypeScope: editing.foodTypeScope || "Both" };
      await (editing.id ? r.updateCategory(editing.id, body) : r.createCategory(body));
      setEditing(null);
      await reload();
    }, { success: "Category sent for admin approval." });
  const remove = (c) =>
    Alert.alert("Delete category?", c.name, [
      { text: "Keep", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => run(async () => { await r.deleteCategory(idOf(c)); await reload(); }, { success: "Category deleted." }) },
    ]);

  return (
    <Page title="Categories" backTo="/restaurant/menu" refreshing={refreshing} onRefresh={refresh}>
      {editing ? (
        <Card>
          <Field label="Name" value={editing.name} onChangeText={(v) => setEditing((e) => ({ ...e, name: v }))} />
          <Chips value={editing.foodTypeScope || "Both"} onChange={(v) => setEditing((e) => ({ ...e, foodTypeScope: v }))} options={[{ value: "Both", label: "Veg & non-veg" }, { value: "Veg", label: "Veg only" }, { value: "Non-Veg", label: "Non-veg only" }]} />
          <Field label="Sort order" value={String(editing.sortOrder ?? "")} onChangeText={(v) => setEditing((e) => ({ ...e, sortOrder: v.replace(/\D/g, "") }))} keyboardType="number-pad" style={{ marginTop: 12 }} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <PrimaryButton title="Cancel" variant="outline" style={{ flex: 1 }} onPress={() => setEditing(null)} />
            <PrimaryButton title="Save" style={{ flex: 1 }} loading={busy} onPress={save} />
          </View>
        </Card>
      ) : (
        <PrimaryButton title="New category" onPress={() => setEditing({ name: "", sortOrder: 0, foodTypeScope: "Both" })} />
      )}
      <Section title="Your categories">
        {loading && !data ? <Loader /> : own.length === 0 ? <EmptyState title="No categories yet" /> : (
          <View style={{ gap: 10 }}>
            {own.map((c) => (
              <ListRow
                key={idOf(c)}
                image={c.image || null}
                title={c.name}
                subtitle={c.rejectionReason ? `Rejected: ${c.rejectionReason}` : undefined}
                badges={c.approvalStatus ? <StatusPill status={c.approvalStatus} /> : c.isActive === false ? <Pill>Inactive</Pill> : null}
                onPress={() => setEditing({ id: idOf(c), name: c.name, image: c.image, type: c.type, sortOrder: c.sortOrder ?? 0, isActive: c.isActive, foodTypeScope: c.foodTypeScope })}
                right={<Trash2 size={18} color="#DC2626" onPress={() => remove(c)} />}
              />
            ))}
          </View>
        )}
      </Section>
    </Page>
  );
}
