// Web seller ProductManagement + AddProduct (/seller/products, /seller/products/add): the catalog
// with search and stock filters, and one form for add / edit. Each variant carries its own price,
// sale price, stock, SKU and up to 3 photos (sent as variantImages_<n>, as on web, max 5
// variants). Approval status comes from the admin. Not ported: CSV bulk upload.
import { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, Switch, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { ImagePlus, Plus, Trash2, X } from "lucide-react-native";
import {
  Card, Chips, EmptyState, Field, Img, ListRow, Loader, Page, Pill, PrimaryButton, Section, SLATE, StatusPill, Text, rupees, toast, useAction, useLoad,
} from "../../components/kit";
import seller from "../../api/seller";

const MAX_VARIANTS = 5;
const MAX_IMAGES = 3;
const STOCK_FILTERS = [
  { value: "", label: "All" },
  { value: "in", label: "In stock" },
  { value: "low", label: "Low stock" },
  { value: "out", label: "Out of stock" },
];
const isLow = (p) => Number(p.stock) > 0 && Number(p.stock) <= Number(p.lowStockAlert || 0);

const idOf = (v) => String(v?._id || v?.id || v || "");

export function SellerProductsScreen() {
  const [search, setSearch] = useState("");
  const [stock, setStock] = useState("");
  // The server filters in / out of stock; name search and "low" are applied here, like web.
  const { data: all, loading, refreshing, refresh } = useLoad(
    async () => (await seller.getProducts({ page: 1, limit: 100, ...(stock === "in" || stock === "out" ? { stockStatus: stock } : {}) }))?.items || [],
    [stock],
  );
  const data = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (all || []).filter((p) => (stock !== "low" || isLow(p)) && (!q || String(p.name).toLowerCase().includes(q) || String(p.sku).toLowerCase().includes(q)));
  }, [all, search, stock]);

  return (
    <Page
      title="Products"
      refreshing={refreshing}
      onRefresh={refresh}
      footer={<PrimaryButton title="Add product" left={<Plus size={18} color="#fff" />} onPress={() => router.push("/seller/products/new")} />}
    >
      <Field placeholder="Search products" value={search} onChangeText={setSearch} />
      <Chips value={stock} onChange={setStock} options={STOCK_FILTERS} />
      <View style={{ gap: 10, marginTop: 14 }}>
        {loading && !all ? (
          <Loader />
        ) : data.length === 0 ? (
          <EmptyState title="No products" detail="Add your first product to start selling." />
        ) : (
          data.map((p) => (
            <ListRow
              key={idOf(p)}
              image={p.mainImage}
              title={p.name}
              subtitle={`${rupees(p.salePrice > 0 && p.salePrice < p.price ? p.salePrice : p.price)} · stock ${p.stock}${p.variants?.length > 1 ? ` · ${p.variants.length} variants` : ""}`}
              badges={
                <>
                  <StatusPill status={p.approvalStatus} />
                  {p.status !== "active" ? <Pill>Inactive</Pill> : null}
                  {Number(p.stock) <= 0 ? <Pill tone="red">Out of stock</Pill> : isLow(p) ? <Pill tone="amber">Low stock</Pill> : null}
                </>
              }
              onPress={() => router.push(`/seller/products/${idOf(p)}`)}
            />
          ))
        )}
      </View>
    </Page>
  );
}

const emptyVariant = () => ({ key: String(Math.random()), name: "", price: "", salePrice: "", stock: "", sku: "", images: [], files: [] });

const fromProduct = (p) => ({
  name: p.name || "",
  description: p.description || "",
  brand: p.brand || "",
  weight: p.weight || "",
  tags: (p.tags || []).join(", "),
  header: idOf(p.headerId),
  category: idOf(p.categoryId),
  packingAmount: String(p.packingAmount || ""),
  lowStockAlert: String(p.lowStockAlert || 5),
  active: p.status !== "inactive",
  variants: (p.variants?.length ? p.variants : [{ name: "Default", price: p.price, salePrice: p.salePrice, stock: p.stock, sku: p.sku, images: p.galleryImages || [] }]).map((v) => ({
    key: idOf(v) || String(Math.random()),
    _id: v._id,
    id: v.id,
    name: v.name || "",
    price: String(v.price ?? ""),
    salePrice: String(v.salePrice ?? ""),
    stock: String(v.stock ?? ""),
    sku: v.sku || "",
    images: Array.isArray(v.images) ? v.images : [],
    files: [],
  })),
});

const BLANK = { name: "", description: "", brand: "", weight: "", tags: "", header: "", category: "", packingAmount: "", lowStockAlert: "5", active: true, variants: [emptyVariant()] };

const slugify = (s) => String(s || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

function VariantEditor({ v, index, onChange, onRemove, canRemove }) {
  const set = (k) => (val) => onChange({ ...v, [k]: val });
  const num = (k) => (val) => onChange({ ...v, [k]: val.replace(/[^0-9.]/g, "") });
  const pick = async () => {
    const left = MAX_IMAGES - v.images.length - v.files.length;
    if (left <= 0) return toast.error(`Up to ${MAX_IMAGES} photos per variant.`);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return toast.error("Allow photo access to add images.");
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true, selectionLimit: left, quality: 0.8 });
    if (res.canceled) return;
    onChange({ ...v, files: [...v.files, ...res.assets.slice(0, left)] });
  };

  return (
    <Card style={{ marginBottom: 10 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <Text style={{ fontWeight: "800" }}>Variant {index + 1}</Text>
        {canRemove ? <Trash2 size={18} color="#DC2626" onPress={onRemove} /> : null}
      </View>
      <Field label="Name (e.g. 500 g, 1 L)" value={v.name} onChangeText={set("name")} />
      <View style={styles.row}>
        <Field label="MRP / price *" value={v.price} onChangeText={num("price")} keyboardType="decimal-pad" style={styles.half} />
        <Field label="Sale price" value={v.salePrice} onChangeText={num("salePrice")} keyboardType="decimal-pad" style={styles.half} />
      </View>
      <View style={styles.row}>
        <Field label="Stock *" value={v.stock} onChangeText={(t) => onChange({ ...v, stock: t.replace(/\D/g, "") })} keyboardType="number-pad" style={styles.half} />
        <Field label="SKU" value={v.sku} onChangeText={set("sku")} autoCapitalize="characters" style={styles.half} />
      </View>
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        {v.images.map((src, i) => (
          <View key={`u${i}`}>
            <Img src={src} style={styles.thumb} />
            <X size={16} color="#fff" style={styles.remove} onPress={() => onChange({ ...v, images: v.images.filter((_, j) => j !== i) })} />
          </View>
        ))}
        {v.files.map((f, i) => (
          <View key={`f${i}`}>
            <Img src={f.uri} style={styles.thumb} />
            <X size={16} color="#fff" style={styles.remove} onPress={() => onChange({ ...v, files: v.files.filter((_, j) => j !== i) })} />
          </View>
        ))}
        {v.images.length + v.files.length < MAX_IMAGES ? (
          <Pressable onPress={pick} style={[styles.thumb, styles.addThumb]}>
            <ImagePlus size={22} color={SLATE[500]} />
          </Pressable>
        ) : null}
      </View>
    </Card>
  );
}

export function SellerProductFormScreen() {
  const { id } = useLocalSearchParams();
  const isNew = !id || id === "new";
  const [form, setForm] = useState(BLANK);
  const [busy, run] = useAction();
  const { data, loading } = useLoad(async () => {
    const [tree, product] = await Promise.all([seller.getCategoryTree(), isNew ? null : seller.getProduct(id)]);
    return { tree: Array.isArray(tree) ? tree : [], product };
  }, [id]);

  useEffect(() => {
    if (data?.product) setForm(fromProduct(data.product));
  }, [data?.product]);

  const headers = useMemo(() => data?.tree || [], [data?.tree]);
  const categories = useMemo(() => headers.find((h) => idOf(h) === form.header)?.children || [], [headers, form.header]);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const setVariant = (i) => (v) => setForm((f) => ({ ...f, variants: f.variants.map((x, j) => (j === i ? v : x)) }));

  const save = () =>
    run(async () => {
      if (!form.name.trim()) throw new Error("Enter the product name.");
      if (!form.header || !form.category) throw new Error("Choose a header and category.");
      const vs = form.variants;
      if (vs.some((v) => !(Number(v.price) > 0) || v.stock === "")) throw new Error("Every variant needs a price and stock.");
      if (vs.some((v) => Number(v.salePrice) > Number(v.price))) throw new Error("Sale price can't be more than the price.");

      const fd = new FormData();
      const first = vs[0];
      const totalStock = vs.reduce((n, v) => n + (Number(v.stock) || 0), 0);
      const fields = {
        name: form.name.trim(),
        slug: slugify(form.name),
        sku: first.sku || "",
        description: form.description,
        brand: form.brand,
        weight: form.weight,
        status: form.active ? "active" : "inactive",
        price: Number(first.price) || 0,
        salePrice: Number(first.salePrice) || 0,
        stock: totalStock,
        packingAmount: Number(form.packingAmount) || 0,
        lowStockAlert: Number(form.lowStockAlert) || 5,
        headerId: form.header,
        categoryId: form.category,
        tags: form.tags,
      };
      Object.entries(fields).forEach(([k, v]) => fd.append(k, String(v)));
      if (isNew) fd.append("clientRequestId", `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
      fd.append(
        "variants",
        JSON.stringify(vs.map((v) => ({ _id: v._id, id: v.id, name: v.name || "Default", price: Number(v.price) || 0, salePrice: Number(v.salePrice) || 0, stock: Number(v.stock) || 0, sku: v.sku, images: v.images }))),
      );
      vs.forEach((v, i) =>
        v.files.forEach((f, j) =>
          fd.append(`variantImages_${i}`, { uri: f.uri, name: f.fileName || `variant_${i}_${j}.jpg`, type: f.mimeType || "image/jpeg" }),
        ),
      );
      await (isNew ? seller.createProduct(fd) : seller.updateProduct(id, fd));
      toast.success(isNew ? "Product submitted for approval." : "Product updated.");
      router.back();
    });

  const remove = () =>
    Alert.alert("Delete product?", "This cannot be undone.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () =>
          run(async () => {
            await seller.deleteProduct(id);
            router.back();
          }, { success: "Product deleted." }),
      },
    ]);

  return (
    <Page title={isNew ? "Add product" : "Edit product"} backTo="/seller/products" footer={<PrimaryButton title={isNew ? "Submit product" : "Save changes"} loading={busy} onPress={save} />}>
      {loading && !data ? (
        <Loader />
      ) : (
        <>
          {!isNew && data?.product ? (
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
              <StatusPill status={data.product.approvalStatus} />
            </View>
          ) : null}
          <Field label="Product name *" value={form.name} onChangeText={set("name")} />
          <Field label="Description" value={form.description} onChangeText={set("description")} multiline />
          <View style={styles.row}>
            <Field label="Brand" value={form.brand} onChangeText={set("brand")} style={styles.half} />
            <Field label="Weight / unit" value={form.weight} onChangeText={set("weight")} style={styles.half} />
          </View>
          <Text style={styles.label}>Header *</Text>
          <Chips value={form.header} onChange={(v) => setForm((f) => ({ ...f, header: v, category: "" }))} options={headers.map((h) => ({ value: idOf(h), label: h.name }))} />
          {form.header ? (
            <>
              <Text style={[styles.label, { marginTop: 12 }]}>Category *</Text>
              {categories.length ? (
                <Chips value={form.category} onChange={set("category")} options={categories.map((c) => ({ value: idOf(c), label: c.name }))} />
              ) : (
                <Text style={{ color: SLATE[500] }}>No categories under this header.</Text>
              )}
            </>
          ) : null}
          <View style={[styles.row, { marginTop: 12 }]}>
            <Field label="Packing charge (₹)" value={form.packingAmount} onChangeText={(t) => set("packingAmount")(t.replace(/[^0-9.]/g, ""))} keyboardType="decimal-pad" style={styles.half} />
            <Field label="Low-stock alert at" value={form.lowStockAlert} onChangeText={(t) => set("lowStockAlert")(t.replace(/\D/g, ""))} keyboardType="number-pad" style={styles.half} />
          </View>
          <Field label="Tags (comma separated)" value={form.tags} onChangeText={set("tags")} />
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ fontWeight: "600" }}>Visible to customers</Text>
            <Switch value={form.active} onValueChange={set("active")} />
          </View>

          <Section title="Variants & photos">
            {form.variants.map((v, i) => (
              <VariantEditor
                key={v.key}
                v={v}
                index={i}
                onChange={setVariant(i)}
                canRemove={form.variants.length > 1}
                onRemove={() => setForm((f) => ({ ...f, variants: f.variants.filter((_, j) => j !== i) }))}
              />
            ))}
            {form.variants.length < MAX_VARIANTS ? (
              <PrimaryButton title="Add variant" variant="outline" onPress={() => setForm((f) => ({ ...f, variants: [...f.variants, emptyVariant()] }))} />
            ) : null}
          </Section>

          {!isNew ? (
            <View style={{ marginTop: 20 }}>
              <PrimaryButton title="Delete product" variant="outline" tone="#DC2626" disabled={busy} onPress={remove} />
            </View>
          ) : null}
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 10 },
  half: { flex: 1 },
  label: { fontSize: 13, fontWeight: "600", color: SLATE[700], marginBottom: 6 },
  thumb: { width: 72, height: 72, borderRadius: 10 },
  addThumb: { borderWidth: 1.5, borderStyle: "dashed", borderColor: SLATE[300], alignItems: "center", justifyContent: "center" },
  remove: { position: "absolute", top: 4, right: 4, backgroundColor: "rgba(0,0,0,0.6)", borderRadius: 10 },
});
