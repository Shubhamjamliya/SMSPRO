// @native
import { Button, Div, H3, H4, Label, P, Span } from "@/dom/elements";
import { Img } from "@/dom/media";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/dom/table";
import { FileReader, alert, document, window } from "@/dom/browser";
import { Input, Optgroup, Option, Select, Textarea } from "@/dom/forms";
import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import SellerPageHeader from "@/modules/seller/components/SellerPageHeader";
import Card from "@/shared/components/ui/Card";
import Badge from "@/shared/components/ui/Badge";
import {
  HiOutlinePlus,
  HiOutlineCube,
  HiOutlineMagnifyingGlass,
  HiOutlineFunnel,
  HiOutlineTrash,
  HiOutlinePencilSquare,
  HiOutlineEye,
  HiOutlinePhoto,
  HiOutlineCurrencyDollar,
  HiOutlineArchiveBox,
  HiOutlineTag,
  HiOutlineScale,
  HiOutlineArrowPath,
  HiOutlineXMark,
  HiOutlineChevronRight,
  HiOutlineCheckCircle,
  HiOutlineExclamationCircle,
  HiOutlineFolderOpen,
  HiOutlineSwatch,
  HiOutlineSquaresPlus,
} from "@/dom/react-icons";
import Modal from "@/shared/components/ui/Modal";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "@/dom/motion";
import { useNavigate, useSearchParams } from "@/dom/router";
import { sellerApi } from "@/modules/seller/services/sellerApi";
import { toast } from "@/dom/toast";
import { MagicCard } from "@/components/ui/magic-card";
import { BlurFade } from "@/components/ui/blur-fade";
import ShimmerButton from "@/components/ui/shimmer-button";
import Pagination from "@/shared/components/ui/Pagination";
import { consumeAddProductJustSaved } from "@/modules/seller/utils/addProductDraft";
import { MAX_PRODUCT_VARIANTS, MAX_VARIANT_IMAGES } from "@/shared/utils/variantMedia";

const ProductMobileCard = React.memo(({
  product: p,
  openEditModal,
  handleDeleteClick,
  setViewingVariants,
  setIsVariantsViewModalOpen,
  cn
}) => {
  const totalStock = (p.variants?.reduce((sum, v) => sum + (Number(v.stock) || 0), 0) || Number(p.stock) || 0);
  const firstVariant = Array.isArray(p.variants) && p.variants.length ? p.variants[0] : null;
  const cardPrice = firstVariant
    ? (Number(firstVariant.salePrice) > 0 ? firstVariant.salePrice : firstVariant.price)
    : (p.salePrice || p.price);
  return (
    <Div className="p-3.5">
      <Div className="flex gap-3">
        <Div className="h-16 w-16 rounded-xl overflow-hidden bg-slate-100 ring-1 ring-slate-200 shrink-0">
          <Img
            src={firstVariant?.images?.[0] || p.mainImage || p.image || "https://images.unsplash.com/photo-1550989460-0adf9ea622e2"}
            alt={p.name}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        </Div>
        <Div className="flex-1 min-w-0">
          <P className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">{p.name}</P>
          <P className="text-[11px] text-slate-500 font-medium truncate mt-0.5">{p.categoryId?.name || "N/A"}</P>
          <Div className="flex items-center justify-between gap-2 mt-1.5">
            <Span className="text-base font-black text-slate-900">₹{cardPrice}</Span>
            <Div className="flex items-center gap-1.5 shrink-0">
              {p.variants?.length > 0 && (
                <Button
                  onClick={() => { setViewingVariants(p); setIsVariantsViewModalOpen(true); }}
                  className="text-[10px] font-bold text-primary bg-primary/5 px-1.5 py-0.5 rounded">
                  {p.variants.length} variants
                </Button>
              )}
              <Span className={cn(
                "text-[10px] font-bold px-1.5 py-0.5 rounded",
                totalStock === 0 ? "bg-rose-50 text-rose-600" : totalStock <= 10 ? "bg-amber-50 text-amber-600" : "bg-emerald-50 text-emerald-600"
              )}>Stock: {totalStock}</Span>
            </Div>
          </Div>
        </Div>
      </Div>
      <Div className="grid grid-cols-3 gap-2 mt-3">
        <Button
          onClick={() => openEditModal(p, true)}
          className="flex items-center justify-center gap-1.5 py-2 rounded-xl ring-1 ring-slate-200 text-slate-700 text-xs font-bold active:scale-95 transition-all">
          <HiOutlineEye className="h-3.5 w-3.5" />
          View
        </Button>
        <Button
          onClick={() => openEditModal(p, false)}
          className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-primary/10 text-primary text-xs font-bold active:scale-95 transition-all">
          <HiOutlinePencilSquare className="h-3.5 w-3.5" />
          Edit
        </Button>
        <Button
          onClick={() => handleDeleteClick(p)}
          className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold active:scale-95 transition-all">
          <HiOutlineTrash className="h-3.5 w-3.5" />
          Delete
        </Button>
      </Div>
    </Div>
  );
});
ProductMobileCard.displayName = "ProductMobileCard";

const ProductRow = React.memo(({
  product: p,
  openEditModal,
  handleDeleteClick,
  setViewingVariants,
  setIsVariantsViewModalOpen,
  cn
}) => {
  const totalStock = (p.variants?.reduce((sum, v) => sum + (Number(v.stock) || 0), 0) || Number(p.stock) || 0);
  const firstVariant = Array.isArray(p.variants) && p.variants.length ? p.variants[0] : null;
  const cardPrice = firstVariant
    ? (Number(firstVariant.salePrice) > 0 ? firstVariant.salePrice : firstVariant.price)
    : (p.salePrice || p.price);
  return (
    <Tr className="ds-table-row">
      <Td className="ds-table-cell">
        <Div className="flex items-center gap-4">
          <Div className="h-16 w-16 rounded-xl overflow-hidden bg-slate-100 ring-1 ring-slate-200">
            <Img
              src={firstVariant?.images?.[0] || p.mainImage || p.image || "https://images.unsplash.com/photo-1550989460-0adf9ea622e2"}
              alt={p.name}
              className="h-full w-full object-cover transition-transform duration-500"
              loading="lazy"
            />
          </Div>
          <Div>
            <P className="font-semibold text-slate-900">
              {p.name}
            </P>
          </Div>
        </Div>
      </Td>
      <Td className="ds-table-cell font-semibold">
        {p.sku ||
          (Array.isArray(p.variants) && p.variants.length > 0 && p.variants[0]?.sku) ||
          "—"}
      </Td>
      <Td className="ds-table-cell text-left">
        <Div className="flex flex-col">
          <Span className="text-xs font-semibold text-slate-900 uppercase tracking-tight bg-slate-100 px-3 py-0.5 rounded-full w-fit">
            {p.headerId?.name || "N/A"}
          </Span>
        </Div>
      </Td>
      <Td className="ds-table-cell">
        <Span className="font-medium text-slate-700">
          {p.categoryId?.name || "N/A"}
        </Span>
      </Td>
      <Td className="ds-table-cell font-bold text-slate-900">
        ₹{firstVariant ? firstVariant.price : p.price}
      </Td>
      <Td className="ds-table-cell font-bold text-emerald-700">
        ₹{cardPrice}
      </Td>
      <Td className="ds-table-cell text-center">
        {p.variants?.length > 0 ? (
          <Div
            onClick={() => {
              setViewingVariants(p);
              setIsVariantsViewModalOpen(true);
            }}
            className="flex flex-col items-center cursor-pointer p-1.5 rounded-xl transition-all active:scale-95 group"
          >
            <Badge
              variant="orange"
              className="text-[10px] font-bold px-3 py-0.5 transition-all animate-pulse"
            >
              {p.variants.length} VARIANTS
            </Badge>
          </Div>
        ) : (
          <Span className="text-xs font-medium text-slate-400 bg-slate-50 border border-slate-100 px-2 py-1 rounded italic">
            None
          </Span>
        )}
      </Td>
      <Td className="ds-table-cell text-center">
        <Span
          className={cn(
            "font-bold",
            totalStock === 0
              ? "text-rose-600"
              : totalStock <= 10
                ? "text-amber-600"
                : "text-emerald-600",
          )}>
          {totalStock}
        </Span>
      </Td>
      <Td className="ds-table-cell text-right">
        <Div className="flex items-center justify-end space-x-2">
          <Button
            onClick={() => openEditModal(p, true)}
            className="p-2 rounded-lg transition-all text-slate-400 shadow-sm ring-1 ring-slate-200"
            title="View Details">
            <HiOutlineEye className="h-4 w-4" />
          </Button>
          <Button
            onClick={() => openEditModal(p, false)}
            className="p-2 rounded-lg transition-all text-slate-600 shadow-sm ring-1 ring-slate-200">
            <HiOutlinePencilSquare className="h-4 w-4" />
          </Button>
          <Button
            onClick={() => handleDeleteClick(p)}
            className="p-2 rounded-lg transition-all text-slate-600 shadow-sm ring-1 ring-slate-200">
            <HiOutlineTrash className="h-4 w-4" />
          </Button>
        </Div>
      </Td>
    </Tr>
  );
});
ProductRow.displayName = "ProductRow";

const ProductManagement = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const qFromUrl = searchParams.get("q") || "";

  const [products, setProducts] = useState([]);
  const [dbCategories, setDbCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [total, setTotal] = useState(0);

  const fetchProducts = useCallback(async (requestedPage = 1) => {
    setIsLoading(true);
    try {
      const res = await sellerApi.getProducts({ page: requestedPage, limit: pageSize });
      if (res.data.success) {
        // Backend returns handleResponse(..., { items, page, limit, total, totalPages })
        const payload = res.data.result || {};
        const rawProducts = Array.isArray(payload.items)
          ? payload.items
          : (res.data.results || []);
        const safe = Array.isArray(rawProducts) ? rawProducts : [];
        setProducts(safe);
        if (typeof payload.total === "number") {
          setTotal(payload.total);
        } else {
          setTotal(safe.length);
        }
        if (typeof payload.page === "number") {
          setPage(payload.page);
        } else {
          setPage(requestedPage);
        }
      }
    } catch (error) {
      toast.error("Failed to fetch products");
    } finally {
      setIsLoading(false);
    }
  }, [pageSize]);

  const fetchCategories = useCallback(async () => {
    try {
      const res = await sellerApi.getCategoryTree();
      if (res.data.success) {
        setDbCategories(res.data.results || res.data.result || []);
      }
    } catch (error) {
      // fail silently
    }
  }, []);

  React.useEffect(() => {
    consumeAddProductJustSaved();
    fetchProducts(1);
    fetchCategories();
  }, []);

  const categories = useMemo(() => dbCategories, [dbCategories]);

  const [searchTerm, setSearchTerm] = useState(qFromUrl);

  React.useEffect(() => {
    if (qFromUrl !== searchTerm) setSearchTerm(qFromUrl);
  }, [qFromUrl]);

  const [filterCategory, setFilterCategory] = useState("all");
  const [filterStatus, setFilterStatus] = useState("All");
  const [priceMin, setPriceMin] = useState("");
  const [priceMax, setPriceMax] = useState("");
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const filterDropdownRef = useRef(null);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState(null);
  const [viewingVariants, setViewingVariants] = useState(null);
  const [isVariantsViewModalOpen, setIsVariantsViewModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [isViewMode, setIsViewMode] = useState(false);
  const [modalTab, setModalTab] = useState("general");
  // Lock body scroll when any modal is open
  useEffect(() => {
    const anyOpen = isProductModalOpen || isDeleteModalOpen || isVariantsViewModalOpen;
    if (anyOpen) {
      const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
      document.body.style.overflow = "hidden";
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    } else {
      document.body.style.overflow = "";
      document.body.style.paddingRight = "";
    }
    return () => {
      document.body.style.overflow = "";
      document.body.style.paddingRight = "";
    };
  }, [isProductModalOpen, isDeleteModalOpen, isVariantsViewModalOpen]);

  // Close filter dropdown on outside click
  React.useEffect(() => {
    if (!isFilterOpen) return;
    const handleClickOutside = (event) => {
      if (
        filterDropdownRef.current &&
        !filterDropdownRef.current.contains(event.target)
      ) {
        setIsFilterOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isFilterOpen]);

  const [formData, setFormData] = useState({
    name: "",
    slug: "",
    sku: "",
    description: "",
    packingAmount: "",
    lowStockAlert: 5,
    category: "",
    header: "",
    subcategory: "",
    status: "active",
    tags: "",
    weight: "",
    brand: "",
    mainImage: null,
    galleryImages: [],
    variants: [
      { id: Date.now(), name: "Default", price: "", salePrice: "", stock: "", sku: "", images: [] },
    ],
  });

  const safeProducts = useMemo(
    () => (Array.isArray(products) ? products : []),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const min = priceMin ? Number(priceMin) : null;
    const max = priceMax ? Number(priceMax) : null;

    return safeProducts.filter((p) => {
      const variantSkus = Array.isArray(p.variants)
        ? p.variants
            .map((v) => (v?.sku || "").toString().toLowerCase())
            .filter(Boolean)
        : [];
      const skuCandidate =
        (p.sku || "").toString().toLowerCase() ||
        (variantSkus.length > 0 ? variantSkus[0] : "");

      const matchesSearch =
        !term ||
        p.name.toLowerCase().includes(term) ||
        (!!skuCandidate && skuCandidate.includes(term));
      const matchesCategory =
        filterCategory === "all" ||
        (p.categoryId?._id || p.categoryId) === filterCategory ||
        (p.headerId?._id || p.headerId) === filterCategory;

      let matchesStatus = filterStatus === "All";
      if (filterStatus === "Active") matchesStatus = p.status === "active";
      if (filterStatus === "Low Stock")
        matchesStatus = p.stock > 0 && p.stock <= 10;
      if (filterStatus === "Out of Stock") matchesStatus = p.stock === 0;

      let matchesPrice = true;
      const effectivePrice = Number(p.salePrice ?? p.price ?? 0);
      if (min !== null && !Number.isNaN(min)) {
        matchesPrice = matchesPrice && effectivePrice >= min;
      }
      if (max !== null && !Number.isNaN(max)) {
        matchesPrice = matchesPrice && effectivePrice <= max;
      }

      return matchesSearch && matchesCategory && matchesStatus && matchesPrice;
    });
  }, [safeProducts, searchTerm, filterCategory, filterStatus, priceMin, priceMax]);

  const getProductTotalStock = (p) => {
    const variantStock = p.variants?.reduce((sum, v) => sum + (Number(v.stock) || 0), 0) || 0;
    return Math.max(Number(p.stock) || 0, variantStock);
  };

  const stats = useMemo(
    () => ({
      total: safeProducts.length,
      lowStock: safeProducts.filter((p) => {
        const stock = getProductTotalStock(p);
        return stock > 0 && stock <= 10;
      }).length,
      outOfStock: safeProducts.filter((p) => getProductTotalStock(p) === 0).length,
      active: safeProducts.filter((p) => p.status === "active").length,
    }),
    [safeProducts],
  );

  const handleSave = async () => {
    try {
      if (!formData.name || !formData.header || !formData.category) {
        toast.error("Please fill product title and categories");
        return;
      }

      const variants = Array.isArray(formData.variants)
        ? formData.variants.slice(0, MAX_PRODUCT_VARIANTS)
        : [];
      if (!variants.length) {
        toast.error("Add at least one variant with price and stock");
        setModalTab("variants");
        return;
      }
      const invalidVariant = variants.find(
        (v) => !v.name || !v.price || Number(v.price) < 1 || v.stock === "" || Number(v.stock) < 0,
      );
      if (invalidVariant) {
        toast.error("Each variant needs a name, price (≥1), and stock (≥0)");
        setModalTab("variants");
        return;
      }
      const badSale = variants.find(
        (v) =>
          v.salePrice !== "" &&
          v.salePrice != null &&
          Number(v.salePrice) > 0 &&
          Number(v.salePrice) > Number(v.price),
      );
      if (badSale) {
        toast.error(
          `${badSale.name || "Variant"}: Sale price cannot be greater than Price (MRP)`,
        );
        setModalTab("variants");
        return;
      }

      const firstVariant = variants[0] || {};
      const totalStock = variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0);

      const data = new FormData();
      data.append("name", formData.name);
      data.append("slug", formData.slug);
      data.append("sku", formData.sku);
      data.append("description", formData.description);
      data.append("price", Number(firstVariant.price) || 0);
      data.append("salePrice", Number(firstVariant.salePrice) || 0);
      data.append("stock", totalStock);
      data.append("packingAmount", Number(formData.packingAmount) || 0);
      data.append("lowStockAlert", Number(formData.lowStockAlert) || 0);
      data.append("headerId", formData.header);
      data.append("categoryId", formData.category);
      data.append("status", formData.status);
      data.append("brand", formData.brand);
      data.append("weight", formData.weight);
      data.append("tags", formData.tags);
      const serializableVariants = variants.map((variant) => ({
        _id: variant._id,
        id: variant.id,
        name: variant.name,
        price: variant.price,
        salePrice: variant.salePrice,
        stock: variant.stock,
        sku: variant.sku,
        images: (Array.isArray(variant.images) ? variant.images : []).filter(
          (url) => url && !String(url).startsWith("data:"),
        ).slice(0, MAX_VARIANT_IMAGES),
      }));
      data.append("variants", JSON.stringify(serializableVariants));

      if (formData.mainImageFile) {
        data.append("mainImage", formData.mainImageFile);
      } else if (formData.mainImage) {
        data.append("mainImage", formData.mainImage);
      }
      if (formData.galleryFiles && formData.galleryFiles.length > 0) {
        formData.galleryFiles.forEach((file) => data.append("galleryImages", file));
      } else if (formData.galleryImages && formData.galleryImages.length > 0) {
        data.append("galleryImages", JSON.stringify(formData.galleryImages));
      }

      if (editingItem) {
        await sellerApi.updateProduct(editingItem._id || editingItem.id, data);
        toast.success("Product updated successfully");
      } else {
        await sellerApi.createProduct(data);
        toast.success("Product created successfully");
      }

      setIsProductModalOpen(false);
      setEditingItem(null);
      fetchProducts();
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to save product");
    }
  };

  const handleImageUpload = (e, type) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onloadend = () => {
        if (type === "main") {
          setFormData({ ...formData, mainImage: reader.result, mainImageFile: file });
        } else {
          setFormData({
            ...formData,
            galleryImages: [...formData.galleryImages, reader.result],
            galleryFiles: [...(formData.galleryFiles || []), file]
          });
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const exportProducts = useCallback(() => {
    console.log("Exporting products...");
    alert("Exporting " + safeProducts.length + " products as CSV (Simulation)");
  }, [safeProducts.length]);

  const handleDeleteClick = useCallback((product) => {
    setItemToDelete(product);
    setIsDeleteModalOpen(true);
  }, []);

  const confirmDelete = useCallback(async () => {
    try {
      await sellerApi.deleteProduct(itemToDelete._id || itemToDelete.id);
      toast.success("Product deleted successfully");
      setIsDeleteModalOpen(false);
      setItemToDelete(null);
      fetchProducts();
    } catch (error) {
      toast.error("Failed to delete product");
    }
  }, [itemToDelete, fetchProducts]);

  const openEditModal = useCallback((item = null, viewMode = false) => {
    setIsViewMode(viewMode);
    if (item) {
      setFormData({
        name: item.name || "",
        slug: item.slug || "",
        sku: item.sku || "",
        description: item.description || "",
        packingAmount: item.packingAmount ?? "",
        lowStockAlert: item.lowStockAlert || 5,
        header: item.headerId?._id || item.headerId || "",
        category: item.categoryId?._id || item.categoryId || "",
        subcategory: item.subcategoryId?._id || item.subcategoryId || "",
        status: item.status || "active",
        tags: Array.isArray(item.tags) ? item.tags.join(", ") : item.tags || "",
        weight: item.weight || "",
        brand: item.brand || "",
        mainImage: item.mainImage || null,
        galleryImages: item.galleryImages || [],
        variants: (item.variants && item.variants.length > 0) ? item.variants.map(v => ({
            ...v,
            id: v._id || Date.now(),
            images: Array.isArray(v.images) ? v.images.filter(Boolean).slice(0, MAX_VARIANT_IMAGES) : [],
          })) : [
          {
            id: Date.now(),
            name: "Default",
            price: item.price || "",
            salePrice: item.salePrice || "",
            stock: item.stock || "",
            sku: item.sku || "",
            images: [],
          },
        ],
      });
      setEditingItem(item);
    } else {
      setFormData({
        name: "",
        slug: "",
        sku: "",
        description: "",
        packingAmount: "",
        lowStockAlert: 5,
        category: "",
        header: "",
        status: "active",
        tags: "",
        weight: "",
        brand: "",
        mainImage: null,
        galleryImages: [],
        variants: [
          {
            id: Date.now(),
            name: "Default",
            price: "",
            salePrice: "",
            stock: "",
            sku: "",
            images: [],
          },
        ],
      });
      setEditingItem(null);
    }
    setModalTab("general");
    setIsProductModalOpen(true);
  }, []);

  return (
    <Div className="space-y-4 pb-16">
      <BlurFade delay={0.1}>
        <SellerPageHeader
          title="Product List"
          badge={
            <Badge
              variant="primary"
              className="text-[9px] px-1.5 py-0 font-bold tracking-wider uppercase bg-primary/10 text-primary">
              Live
            </Badge>
          }
          description="Track your items, prices, and how many are left in stock."
          actions={
          <Div className="flex w-full items-center gap-3">
            <ShimmerButton
              onClick={() => navigate("/seller/products/add")}
              className="w-full justify-center px-6 py-2.5 rounded-lg text-xs font-bold shadow-xl flex items-center space-x-2 text-white"
              background="var(--color-orange-500)">
              <HiOutlinePlus className="h-4 w-4 mr-2" />
              <Span>ADD NEW PRODUCT</Span>
            </ShimmerButton>
          </Div>
          }
        />
      </BlurFade>

      {/* Quick Stats */}
      <Div className="grid grid-cols-2 gap-3">
        {[
          {
            label: "All Items",
            val: stats.total,
            icon: HiOutlineCube,
            color: "text-primary",
            bg: "bg-primary/5",
            status: "All",
          },
          {
            label: "Active Items",
            val: stats.active,
            icon: HiOutlineCheckCircle,
            color: "text-emerald-600",
            bg: "bg-emerald-50",
            status: "Active",
          },
          {
            label: "Low Stock",
            val: stats.lowStock,
            icon: HiOutlineExclamationCircle,
            color: "text-amber-600",
            bg: "bg-amber-50",
            status: "Low Stock",
          },
          {
            label: "Out of Stock",
            val: stats.outOfStock,
            icon: HiOutlineArchiveBox,
            color: "text-rose-600",
            bg: "bg-rose-50",
            status: "Out of Stock",
          },
        ].map((stat, i) => (
          <BlurFade key={i} delay={0.1 + i * 0.05}>
            <Div
              onClick={() => setFilterStatus(stat.status)}
              className={cn(
                "cursor-pointer rounded-lg transition-all duration-300",
                filterStatus === stat.status
                  ? "ring-2 ring-red-500 shadow-lg"
                  : "",
              )}>
              <MagicCard
                className="border-none shadow-sm ring-1 ring-slate-100 p-0 overflow-hidden group bg-white"
                gradientColor={
                  stat.bg.includes("orange")
                    ? "var(--color-orange-50)"
                    : stat.bg.includes("emerald")
                      ? "#ecfdf5"
                      : stat.bg.includes("amber")
                        ? "#FBF7EC"
                        : "#fff1f2"
                }>
                <Div className="flex items-center gap-2 p-3 relative z-10">
                  <Div
                    className={cn(
                      "h-10 w-10 rounded-lg flex items-center justify-center transition-transform duration-300 shadow-sm shrink-0",
                      stat.bg,
                      stat.color,
                    )}>
                    <stat.icon className="h-5 w-5" />
                  </Div>
                  <Div className="min-w-0">
                    <P className="text-[10px] font-bold text-slate-600 uppercase tracking-wide truncate">
                      {stat.label}
                    </P>
                    <H4 className="text-xl font-black text-slate-900 tracking-tight">
                      {stat.val}
                    </H4>
                  </Div>
                </Div>
              </MagicCard>
            </Div>
          </BlurFade>
        ))}
      </Div>

      {/* Toolbox */}
      <BlurFade delay={0.25}>
        <Card className="relative z-30 border-none shadow-sm ring-1 ring-slate-100 p-3 bg-white/60 backdrop-blur-xl">
          <Div className="flex flex-col gap-3 items-center">
            <Div className="relative flex-1 group w-full">
              <HiOutlineMagnifyingGlass className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-600 group-focus-within:text-primary transition-all" />
              <Input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  const value = e.target.value;
                  setSearchTerm(value);
                  const next = new URLSearchParams(searchParams);
                  if (value) {
                    next.set("q", value);
                  } else {
                    next.delete("q");
                  }
                  setSearchParams(next);
                }}
                placeholder="Search by name or SKU..."
                className="w-full pl-10 pr-4 py-2.5 bg-slate-100/50 border-none rounded-lg text-sm font-semibold text-slate-700 placeholder:text-slate-500 focus:ring-2 focus:ring-primary/5 transition-all outline-none"
              />
            </Div>
            <Div className="relative flex gap-2 shrink-0 w-full">
              <Select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="flex-1 px-4 py-2.5 bg-white ring-1 ring-slate-200 rounded-lg text-xs font-bold text-slate-700 focus:ring-2 focus:ring-primary/5 outline-none appearance-none cursor-pointer">
                <Option value="all">All Categories</Option>
                {categories.map((h) => (
                  <Optgroup key={h._id || h.id} label={h.name}>
                    {(h.children || []).map((c) => (
                      <Option key={c._id || c.id} value={c._id || c.id}>
                        {c.name}
                      </Option>
                    ))}
                  </Optgroup>
                ))}
              </Select>
              <Button
                onClick={() => setIsFilterOpen((prev) => !prev)}
                className="flex items-center space-x-2 px-4 py-2.5 bg-white ring-1 ring-slate-200 rounded-lg text-xs font-bold text-slate-600 transition-all"
              >
                <HiOutlineFunnel className="h-4 w-4" />
                <Span>Filters</Span>
              </Button>
            </Div>
          </Div>
        </Card>
      </BlurFade>

      {/* Product Table */}
      <BlurFade delay={0.3}>
        <Card className="relative z-10 border-none shadow-xl ring-1 ring-slate-100 overflow-hidden rounded-3xl">
          {/* Mobile Card List */}
          <Div className="divide-y divide-slate-100">
            {filteredProducts.length === 0 ? (
              <Div className="flex flex-col items-center justify-center py-12 px-4">
                <HiOutlineFolderOpen className="h-10 w-10 text-slate-300 mb-3" />
                <P className="text-sm font-bold text-slate-600">No products found</P>
                <P className="text-xs text-slate-400 mt-1">Try adjusting your filters</P>
              </Div>
            ) : filteredProducts.map((p) => (
              <ProductMobileCard
                key={p._id || p.id}
                product={p}
                openEditModal={openEditModal}
                handleDeleteClick={handleDeleteClick}
                setViewingVariants={setViewingVariants}
                setIsVariantsViewModalOpen={setIsVariantsViewModalOpen}
                cn={cn}
              />
            ))}
          </Div>

          {/* Desktop Table */}
          <Div className="hidden overflow-x-auto">
            <Table className="ds-table">
              <Thead className="ds-table-header">
                <Tr>
                  <Th className="ds-table-header-cell text-left">
                    Product
                  </Th>
                  <Th className="ds-table-header-cell text-left">
                    Product Code
                  </Th>
                  <Th className="ds-table-header-cell text-left">
                    Header
                  </Th>
                  <Th className="ds-table-header-cell text-left">
                    Category
                  </Th>
                  <Th className="ds-table-header-cell text-left">
                    Reg. Price
                  </Th>
                  <Th className="ds-table-header-cell text-left">
                    Discounted Price
                  </Th>
                  <Th className="ds-table-header-cell text-center">
                    Variant
                  </Th>
                  <Th className="ds-table-header-cell text-center">
                    Stock
                  </Th>
                  <Th className="ds-table-header-cell text-right">
                    Actions
                  </Th>
                </Tr>
              </Thead>
              <Tbody>
                {filteredProducts.map((p) => (
                  <ProductRow
                    key={p._id || p.id}
                    product={p}
                    openEditModal={openEditModal}
                    handleDeleteClick={handleDeleteClick}
                    setViewingVariants={setViewingVariants}
                    setIsVariantsViewModalOpen={setIsVariantsViewModalOpen}
                    cn={cn}
                  />
                ))}
              </Tbody>
            </Table>
          </Div>
        </Card>
      </BlurFade>

      {isFilterOpen && (
        <Div
          ref={filterDropdownRef}
          className="fixed z-[9999] right-4 top-auto w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white shadow-xl p-4 space-y-3"
          style={{ maxWidth: '320px' }}
        >
          <Div>
            <P className="text-[11px] font-semibold text-slate-600 uppercase tracking-[0.18em] mb-1">
              Status
            </P>
            <Select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-primary/10 outline-none bg-white"
            >
              <Option value="All">All</Option>
              <Option value="Active">Active</Option>
              <Option value="Low Stock">Low Stock</Option>
              <Option value="Out of Stock">Out of Stock</Option>
            </Select>
          </Div>
          <Div className="grid grid-cols-2 gap-2">
            <Div>
              <P className="text-[11px] font-semibold text-slate-600 uppercase tracking-[0.18em] mb-1">
                Min Price
              </P>
              <Input
                type="number"
                min="0"
                value={priceMin}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "" || Number(val) >= 0) setPriceMin(val);
                }}
                placeholder="e.g. 100"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-primary/10 outline-none bg-white"
              />
            </Div>
            <Div>
              <P className="text-[11px] font-semibold text-slate-600 uppercase tracking-[0.18em] mb-1">
                Max Price
              </P>
              <Input
                type="number"
                min="1"
                value={priceMax}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "" || Number(val) >= 1) setPriceMax(val);
                }}
                placeholder="e.g. 1000"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-primary/10 outline-none bg-white"
              />
            </Div>
          </Div>
          <Div className="flex items-center justify-between pt-1">
            <Button
              type="button"
              onClick={() => {
                setFilterCategory("all");
                setFilterStatus("All");
                setPriceMin("");
                setPriceMax("");
                setSearchTerm("");
                setSearchParams({});
              }}
              className="text-[11px] font-bold text-slate-600"
            >
              Clear
            </Button>
            <Button
              type="button"
              onClick={() => setIsFilterOpen(false)}
              className="px-3 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-200 text-slate-700"
            >
              Done
            </Button>
          </Div>
        </Div>
      )}

      <Div className="mt-4">
        <Pagination
          className="flex-col gap-2"
          page={page}
          totalPages={Math.ceil(total / pageSize) || 1}
          total={total}
          pageSize={pageSize}
          onPageChange={(p) => fetchProducts(p)}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setPage(1);
            fetchProducts(1);
          }}
          loading={isLoading}
        />
      </Div>

      {/* Edit Modal (Copy from Admin) */}
      <AnimatePresence>
        {isProductModalOpen && (
          <Div className="fixed inset-0 z-[100] flex items-center justify-center p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-md"
              onClick={() => setIsProductModalOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="w-full max-w-5xl relative z-10 bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col">
              {/* Modal Header */}
              <Div className="flex items-center justify-between p-6 border-b border-slate-100">
                <Div className="flex items-center space-x-3">
                  <Div className="h-10 w-10 bg-slate-900 text-white rounded-xl flex items-center justify-center">
                    <HiOutlineCube className="h-5 w-5" />
                  </Div>
                  <Div>
                    <H3 className="text-lg font-bold text-slate-900">
                      {isViewMode ? 'Product Details' : 'Edit Product'}
                    </H3>
                    <Div className="flex items-center space-x-2 mt-0.5">
                      <Badge
                        variant="primary"
                        className="text-[7px] font-bold uppercase tracking-widest px-1 bg-primary/10 text-primary">
                        SELLER
                      </Badge>
                      <HiOutlineChevronRight className="h-2.5 w-2.5 text-slate-300" />
                      <Span className="text-xs font-bold text-slate-600 uppercase tracking-widest">
                        {formData.sku || "PENDING SKU"}
                      </Span>
                    </Div>
                  </Div>
                </Div>
                <Button
                  onClick={() => setIsProductModalOpen(false)}
                  className="p-2 rounded-full transition-colors text-slate-600">
                  <HiOutlineXMark className="h-5 w-5" />
                </Button>
              </Div>

              <Div className="flex flex-col flex-1 min-h-[400px] max-h-[calc(100vh-200px)] overflow-hidden">
                {/* Modal Sidebar Tabs */}
                <Div className="bg-slate-50/50 border-r border-slate-100 p-4 space-y-1 overflow-y-auto">
                  {[
                    {
                      id: "general",
                      label: "General Info",
                      icon: HiOutlineTag,
                    },
                    {
                      id: "variants",
                      label: "Variants & Packing",
                      icon: HiOutlineSwatch,
                    },
                    {
                      id: "category",
                      label: "Groups",
                      icon: HiOutlineFolderOpen,
                    },
                    { id: "media", label: "Photos", icon: HiOutlinePhoto },
                  ].map((tab) => (
                    <Button
                      key={tab.id}
                      onClick={() => setModalTab(tab.id)}
                      className={cn(
                        "w-full flex items-center space-x-3 px-4 py-3 rounded-xl text-xs font-bold transition-all text-left",
                        modalTab === tab.id
                          ? "bg-white text-primary shadow-sm ring-1 ring-slate-100"
                          : "text-slate-600",
                      )}>
                      <tab.icon className="h-4 w-4" />
                      <Span>{tab.label}</Span>
                    </Button>
                  ))}

                  <Div className="pt-8 px-4">
                    <Div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-100">
                      <P className="text-[9px] font-bold text-emerald-600 uppercase tracking-widest mb-1">
                        Status
                      </P>
                      <Select
                        value={formData.status}
                        onChange={(e) =>
                          setFormData({ ...formData, status: e.target.value })
                        }
                        disabled={isViewMode}
                        className="w-full bg-transparent border-none text-xs font-bold text-emerald-700 outline-none p-0 cursor-pointer focus:ring-0 disabled:opacity-80">
                        <Option value="active">PUBLISHED</Option>
                        <Option value="inactive">DRAFT</Option>
                      </Select>
                    </Div>
                  </Div>
                </Div>

                {/* Modal Content Area */}
                <Div className="flex-1 p-5 overflow-y-auto">
                  {modalTab === "general" && (
                    <Div className="space-y-6 animate-in fade-in slide-in-from-right-2 duration-300">
                      <Div className="grid grid-cols-1 gap-6">
                        <Div className="space-y-1.5 flex flex-col">
                          <Label className="text-[10px] font-bold text-slate-600 uppercase tracking-widest ml-1">
                            Product Title
                          </Label>
                          <Input
                            value={formData.name}
                            onChange={(e) =>
                              setFormData({ ...formData, name: e.target.value })
                            }
                            className="w-full px-4 py-2.5 bg-slate-100 border-none rounded-xl text-sm font-semibold outline-none ring-primary/5 focus:ring-2"
                            placeholder="e.g. Premium Basmati Rice"
                            disabled={isViewMode}
                          />
                        </Div>
                        <Div className="space-y-1.5 flex flex-col">
                          <Label className="text-[10px] font-bold text-slate-600 uppercase tracking-widest ml-1">
                            Web Address
                          </Label>
                          <Div className="flex items-center bg-slate-50 rounded-xl px-4 py-2.5">
                            <Span className="text-[10px] text-slate-600 font-bold mr-1">
                              /product/
                            </Span>
                            <Input
                              value={formData.slug}
                              onChange={(e) =>
                                setFormData({
                                  ...formData,
                                  slug: e.target.value,
                                })
                              }
                              className="flex-1 bg-transparent border-none text-sm text-slate-600 font-semibold outline-none"
                              placeholder="premium-basmati-rice"
                              disabled={isViewMode}
                            />
                          </Div>
                        </Div>
                      </Div>
                      <Div className="space-y-1.5 flex flex-col">
                        <Label className="text-[10px] font-bold text-slate-600 uppercase tracking-widest ml-1">
                          About this item
                        </Label>
                        <Textarea
                          value={formData.description}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              description: e.target.value,
                            })
                          }
                          onWheel={(e) => e.stopPropagation()}
                          onTouchMove={(e) => e.stopPropagation()}
                          className="w-full px-4 py-3 bg-slate-100 border-none rounded-2xl text-sm font-semibold min-h-[160px] max-h-[260px] outline-none resize-none overflow-y-auto custom-scrollbar"
                          placeholder="Describe the item here..."
                          disabled={isViewMode}
                        />
                      </Div>
                      <Div className="grid grid-cols-1 gap-6">
                        <Div className="space-y-1.5 flex flex-col">
                          <Label className="text-[10px] font-bold text-slate-600 uppercase tracking-widest ml-1">
                            Brand Name
                          </Label>
                          <Input
                            value={formData.brand}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                brand: e.target.value,
                              })
                            }
                            className="w-full px-4 py-2.5 bg-slate-100 border-none rounded-xl text-sm font-semibold outline-none ring-primary/5 focus:ring-2"
                            placeholder="e.g. Amul"
                            disabled={isViewMode}
                          />
                        </Div>
                        <Div className="space-y-1.5 flex flex-col">
                          <Label className="text-[10px] font-bold text-slate-600 uppercase tracking-widest ml-1">
                            Product Code
                          </Label>
                          <Input
                            value={formData.sku}
                            onChange={(e) =>
                              setFormData({ ...formData, sku: e.target.value })
                            }
                            className="w-full px-4 py-2.5 bg-slate-100 border-none rounded-xl text-sm font-mono font-bold outline-none ring-primary/5 focus:ring-2"
                            placeholder="AUTO-GENERATED"
                          />
                        </Div>
                      </Div>
                    </Div>
                  )}

{/* Additional tabs populated as needed */}
                  {modalTab === "category" && (
                    <Div className="space-y-6 animate-in fade-in slide-in-from-right-2 duration-300">
                      <Div className="grid grid-cols-1 gap-6">
                        <Div className="space-y-1.5 flex flex-col">
                          <Label className="text-[10px] font-bold text-slate-600 uppercase tracking-widest ml-1">
                            Main Group <Span className="text-rose-500">*</Span>
                          </Label>
                          <Select
                            value={formData.header}
                            onChange={(e) =>
                              setFormData({ ...formData, header: e.target.value, category: "", subcategory: "" })
                            }
                            disabled={isViewMode}
                            className="w-full px-4 py-2.5 bg-slate-100 border-none rounded-xl text-sm font-bold outline-none cursor-pointer disabled:opacity-50">
                            <Option value="">Select Main Group</Option>
                            {categories.map((h) => (
                              <Option key={h._id || h.id} value={h._id || h.id}>
                                {h.name}
                              </Option>
                            ))}
                          </Select>
                        </Div>
                        <Div className="space-y-1.5 flex flex-col">
                          <Label className="text-[10px] font-bold text-slate-600 uppercase tracking-widest ml-1">
                            Specific Category <Span className="text-rose-500">*</Span>
                          </Label>
                          <Select
                            value={formData.category}
                            onChange={(e) =>
                              setFormData({ ...formData, category: e.target.value, subcategory: "" })
                            }
                            disabled={isViewMode || !formData.header}
                            className="w-full px-4 py-2.5 bg-slate-100 border-none rounded-xl text-sm font-bold outline-none cursor-pointer disabled:opacity-50">
                            <Option value="">Select Category</Option>
                            {categories
                              .find((h) => (h._id || h.id) === formData.header)
                              ?.children?.map((c) => (
                                <Option key={c._id || c.id} value={c._id || c.id}>
                                  {c.name}
                                </Option>
                              ))}
                          </Select>
                        </Div>
                      </Div>
                    </Div>
                  )}

                  {modalTab === "media" && (
                    <Div className="space-y-8 animate-in fade-in slide-in-from-right-2 duration-300">
                      <Div className="space-y-3">
                        <Label className="text-xs font-bold text-slate-600 uppercase tracking-widest ml-1">
                          Main Cover Photo
                        </Label>
                        <Div className="flex flex-col items-start gap-6">
                          <Div className="w-48 aspect-square rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 flex flex-col items-center justify-center group transition-all overflow-hidden relative">
                            {!isViewMode && (
                              <Input
                                type="file"
                                className="absolute inset-0 opacity-0 cursor-pointer z-10"
                                onChange={(e) => handleImageUpload(e, "main")}
                              />
                            )}
                            {formData.mainImage ? (
                              <Img src={formData.mainImage} alt="Main Preview" className="w-full h-full object-cover" />
                            ) : (
                              <Div className="flex flex-col items-center">
                                <HiOutlinePhoto className="h-10 w-10 text-slate-200" />
                                {!isViewMode && <P className="text-[10px] text-slate-600 font-bold mt-2">UPLOAD</P>}
                              </Div>
                            )}
                          </Div>
                        </Div>
                      </Div>

                      <Div className="space-y-3">
                        <Label className="text-xs font-bold text-slate-600 uppercase tracking-widest ml-1">
                          Gallery Images
                        </Label>
                        <Div className="flex flex-wrap items-start gap-4">
                          {formData.galleryImages?.map((img, idx) => (
                            <Div key={idx} className="w-32 aspect-square rounded-2xl border-2 border-slate-200 bg-slate-50 relative overflow-hidden group">
                              <Img src={img} alt={`Gallery ${idx + 1}`} className="w-full h-full object-cover" />
                              {!isViewMode && (
                                <Button
                                  type="button"
                                  onClick={() => {
                                    const newGallery = formData.galleryImages.filter((_, i) => i !== idx);
                                    const newFiles = formData.galleryFiles?.filter((_, i) => i !== idx);
                                    setFormData({ ...formData, galleryImages: newGallery, galleryFiles: newFiles });
                                  }}
                                  className="absolute top-2 right-2 p-1.5 bg-white/90 text-primary rounded-lg"
                                >
                                  <HiOutlineTrash className="w-4 h-4" />
                                </Button>
                              )}
                            </Div>
                          ))}

                          {!isViewMode && (
                            <Div className="w-32 aspect-square rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 flex flex-col items-center justify-center group transition-all cursor-pointer relative">
                              <Input
                                type="file"
                                multiple
                                className="absolute inset-0 opacity-0 cursor-pointer z-10"
                                onChange={(e) => handleImageUpload(e, "gallery")}
                              />
                              <HiOutlinePhoto className="h-8 w-8 text-slate-200" />
                              <P className="text-[10px] text-slate-600 font-bold mt-2">ADD MORE</P>
                            </Div>
                          )}
                        </Div>
                      </Div>
                    </Div>
                  )}

                  {modalTab === "variants" && (
                    <Div className="space-y-6 animate-in fade-in slide-in-from-right-2 duration-300">
                      <Div className="grid grid-cols-1 gap-4 p-4 rounded-2xl border border-amber-100 bg-amber-50/40">
                        <Div className="space-y-1.5 flex flex-col">
                          <Label className="text-[10px] font-bold text-slate-700 uppercase tracking-widest ml-1">Packing amount (₹)</Label>
                          <Input type="number" min="0" step="0.01" value={formData.packingAmount} onChange={(e) => setFormData({ ...formData, packingAmount: e.target.value })} disabled={isViewMode} placeholder="Per unit at checkout" className="w-full px-4 py-2.5 bg-white border-none rounded-xl text-sm font-bold outline-none ring-1 ring-amber-100" />
                          <P className="text-[10px] font-medium text-slate-500 ml-1">Shown at checkout and added to seller earnings.</P>
                        </Div>
                        <Div className="space-y-1.5 flex flex-col">
                          <Label className="text-[9px] font-bold text-rose-500 uppercase tracking-widest ml-1">Alert when total stock is below</Label>
                          <Input type="number" min="0" value={formData.lowStockAlert} onChange={(e) => setFormData({ ...formData, lowStockAlert: e.target.value })} disabled={isViewMode} className="w-full px-4 py-2.5 bg-rose-50/30 border-none rounded-xl text-sm font-bold text-rose-600 outline-none" />
                          <P className="text-[10px] font-medium text-slate-500 ml-1">Total stock = sum of variant stocks ({(formData.variants || []).reduce((sum, v) => sum + (Number(v.stock) || 0), 0)}).</P>
                        </Div>
                      </Div>
                      <Div className="flex items-center justify-between">
                        <H4 className="text-sm font-bold">Product Variants</H4>
                        {!isViewMode && (
                          <Button
                            type="button"
                            onClick={() => {
                              if ((formData.variants || []).length >= MAX_PRODUCT_VARIANTS) {
                                toast.error(`You can add at most ${MAX_PRODUCT_VARIANTS} variants`);
                                return;
                              }
                              setFormData({ ...formData, variants: [...formData.variants, { id: Date.now(), name: "", price: "", salePrice: "", stock: "", sku: "", images: [] }] });
                            }}
                            disabled={(formData.variants || []).length >= MAX_PRODUCT_VARIANTS}
                            className="bg-primary/10 text-primary px-3 py-1 rounded-lg text-[10px] font-bold disabled:opacity-40">+ ADD</Button>
                        )}
                      </Div>

                        <Div className="space-y-3">
                          {formData.variants.map((v, i) => (
                          <Div key={v.id} className="p-4 bg-slate-50 rounded-2xl border border-slate-100 grid grid-cols-1 gap-4 items-end">
                            <Div className="space-y-1">
                              <Label className="text-[8px] font-bold text-slate-600 uppercase tracking-widest ml-1">Variant Name</Label>
                              <Input value={v.name} onChange={e => {
                                const news = [...formData.variants];
                                news[i].name = e.target.value;
                                setFormData({ ...formData, variants: news });
                              }} placeholder="e.g. 1kg" className="w-full bg-white px-3 py-2 rounded-xl text-xs ring-1 ring-slate-100 outline-none" disabled={isViewMode} />
                            </Div>
                            <Div className="space-y-1">
                              <Label className="text-[8px] font-bold text-slate-600 uppercase tracking-widest ml-1">Price</Label>
                              <Input type="number" value={v.price} onChange={e => {
                                const news = [...formData.variants];
                                news[i].price = e.target.value;
                                setFormData({ ...formData, variants: news });
                              }} placeholder="Price" className="w-full bg-white px-3 py-2 rounded-xl text-xs ring-1 ring-slate-100 outline-none" disabled={isViewMode} />
                            </Div>
                            <Div className="space-y-1">
                              <Label className="text-[8px] font-bold text-emerald-400 uppercase tracking-widest ml-1">Sale Price</Label>
                              <Input type="number" value={v.salePrice} onChange={e => {
                                const news = [...formData.variants];
                                news[i].salePrice = e.target.value;
                                setFormData({ ...formData, variants: news });
                              }} placeholder="Sale" className="w-full bg-emerald-50/50 px-3 py-2 rounded-xl text-xs ring-1 ring-emerald-100 text-emerald-700 outline-none" disabled={isViewMode} />
                            </Div>
                            <Div className="space-y-1">
                              <Label className="text-[8px] font-bold text-slate-600 uppercase tracking-widest ml-1">Stock</Label>
                              <Input type="number" value={v.stock} onChange={e => {
                                const news = [...formData.variants];
                                news[i].stock = e.target.value;
                                setFormData({ ...formData, variants: news });
                              }} placeholder="Stock" className="w-full bg-white px-3 py-2 rounded-xl text-xs ring-1 ring-slate-100 outline-none" disabled={isViewMode} />
                            </Div>
                            <Div className="flex items-center gap-2">
                              <Div className="flex-1 space-y-1">
                                <Label className="text-[8px] font-bold text-slate-600 uppercase tracking-widest ml-1">SKU</Label>
                                <Input value={v.sku} onChange={e => {
                                  const news = [...formData.variants];
                                  news[i].sku = e.target.value;
                                  setFormData({ ...formData, variants: news });
                                }} placeholder="SKU" className="w-full bg-white px-3 py-2 rounded-xl text-[10px] ring-1 ring-slate-100 outline-none" disabled={isViewMode} />
                              </Div>
                              {!isViewMode && (
                                <Button type="button" onClick={() => setFormData({ ...formData, variants: formData.variants.filter((_, idx) => idx !== i) })} className="text-rose-500 p-2 rounded-lg shrink-0 mb-0.5">
                                  <HiOutlineTrash className="h-4 w-4" />
                                </Button>
                              )}
                            </Div>
                          </Div>
                          ))}
                        </Div>

                    </Div>
                  )}
                </Div>
              </Div>

              {/* Modal Footer */}
              <Div className="p-6 border-t border-slate-100 bg-slate-50/50 flex items-center justify-end gap-3">
                <Button
                  onClick={() => setIsProductModalOpen(false)}
                  className="px-6 py-2.5 rounded-xl text-xs font-bold text-slate-600">
                  CLOSE
                </Button>
                {!isViewMode && (
                  <Button
                    onClick={handleSave}
                    className="bg-primary text-white px-10 py-2.5 rounded-xl text-xs font-bold shadow-xl transition-all">
                    SAVE CHANGES
                  </Button>
                )}
              </Div>
            </motion.div>
          </Div>
        )}
      </AnimatePresence>

      {/* Delete Modal */}
      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        title="Confirm Deletion"
        size="sm"
        footer={
          <Div className="flex gap-4 justify-end w-full">
            <Button
              onClick={() => setIsDeleteModalOpen(false)}
              className="px-4 py-2 text-sm font-semibold text-slate-600 transition-colors">
              Cancel
            </Button>
            <Button
              onClick={confirmDelete}
              className="px-6 py-2.5 bg-rose-600 text-white rounded-xl text-sm font-semibold shadow-lg shadow-rose-100 transition-all active:scale-95">
              Delete product
            </Button>
          </Div>
        }>
        <Div className="px-6 py-6 flex flex-col items-center text-center space-y-5">
          <Div className="h-18 w-18 bg-rose-50 rounded-full flex items-center justify-center text-rose-500">
            <HiOutlineTrash className="h-9 w-9" />
          </Div>
          <Div className="space-y-2 max-w-md">
            <H4 className="text-lg font-semibold text-slate-900">
              Are you absolutely sure?
            </H4>
            <P className="text-sm text-slate-600 leading-relaxed">
              This action cannot be undone. This will permanently remove{" "}
              <Span className="font-semibold text-slate-900">
                {itemToDelete?.name}
              </Span>{" "}
              from the catalog.
            </P>
          </Div>
        </Div>
      </Modal>

      {/* Viewing Variants Modal */}
      <Modal
        isOpen={isVariantsViewModalOpen}
        onClose={() => setIsVariantsViewModalOpen(false)}
        title="Product Variants Details"
        size="lg"
      >
        <Div className="py-2">
          <Div className="flex items-center gap-4 mb-6 p-4 bg-slate-50 rounded-2xl border border-slate-100">
            <Div className="h-16 w-16 bg-white rounded-xl shadow-sm overflow-hidden flex items-center justify-center border border-slate-100">
              {viewingVariants?.mainImage || viewingVariants?.galleryImages?.[0] || viewingVariants?.image ? (
                <Img src={viewingVariants.mainImage || viewingVariants.galleryImages?.[0] || viewingVariants.image} alt="" className="h-full w-full object-cover" />
              ) : (
                <HiOutlineCube className="h-8 w-8 text-slate-200" />
              )}
            </Div>
            <Div>
              <H3 className="text-lg font-black text-slate-900 leading-tight">{viewingVariants?.name}</H3>
              <Div className="flex items-center gap-2 mt-1">
                <Badge variant="primary" className="text-[8px] font-bold uppercase tracking-widest px-1.5 py-0.5">{viewingVariants?.categoryId?.name || 'Category'}</Badge>
                <Span className="text-xs font-bold text-slate-600 uppercase tracking-widest">Master SKU: {viewingVariants?.sku || viewingVariants?._id?.slice(-6).toUpperCase() || 'N/A'}</Span>
              </Div>
            </Div>
          </Div>

          <Div className="overflow-hidden rounded-2xl border border-slate-100 shadow-sm bg-white">
            <Table className="w-full text-left">
              <Thead>
                <Tr className="bg-slate-50/50 border-b border-slate-100">
                  <Th className="px-6 py-4 text-[10px] font-black text-slate-600 uppercase tracking-widest">Variant Specification</Th>
                  <Th className="px-6 py-4 text-[10px] font-black text-slate-600 uppercase tracking-widest text-center">Unit Price</Th>
                  <Th className="px-6 py-4 text-[10px] font-black text-slate-600 uppercase tracking-widest text-center">Available Stock</Th>
                  <Th className="px-6 py-4 text-[10px] font-black text-slate-600 uppercase tracking-widest text-right">Variant SKU</Th>
                </Tr>
              </Thead>
              <Tbody className="divide-y divide-slate-50">
                {viewingVariants?.variants?.map((v, idx) => (
                  <Tr key={idx} className="transition-all cursor-default">
                    <Td className="px-6 py-4">
                      <Div className="flex items-center gap-3">
                        {v.images?.[0] ? (
                          <Div className="h-10 w-10 rounded-lg overflow-hidden bg-white ring-1 ring-slate-100 shrink-0">
                            <Img src={v.images[0]} alt="" className="h-full w-full object-cover" />
                          </Div>
                        ) : null}
                        <Div className="flex flex-col">
                          <Span className="text-xs font-black text-slate-700 transition-colors">{v.name}</Span>
                          <Span className="text-[9px] text-slate-600 font-bold uppercase tracking-widest mt-0.5">Variation {idx + 1}</Span>
                        </Div>
                      </Div>
                    </Td>
                    <Td className="px-6 py-4 text-center">
                      <Div className="flex flex-col items-center">
                        <Span className={cn("text-xs font-bold", v.salePrice > 0 ? "text-slate-600 line-through scale-90" : "text-slate-900")}>₹{v.price}</Span>
                        {v.salePrice > 0 && <Span className="text-xs font-bold text-emerald-600">₹{v.salePrice}</Span>}
                      </Div>
                    </Td>
                    <Td className="px-6 py-4 text-center">
                      <Badge variant={v.stock === 0 ? "rose" : v.stock <= 10 ? "amber" : "emerald"} className="text-[10px] font-black uppercase tracking-widest px-2 shadow-sm">
                        {v.stock === 0 ? 'OUT OF STOCK' : `${v.stock} UNITS`}
                      </Badge>
                    </Td>
                    <Td className="px-6 py-4 text-right">
                      <Span className="text-[10px] font-bold text-slate-600 font-mono tracking-tighter uppercase bg-slate-100 px-2 py-1 rounded-lg">
                        {v.sku || 'N/A'}
                      </Span>
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </Div>

          <Div className="mt-8 flex justify-end">
            <Button
              onClick={() => setIsVariantsViewModalOpen(false)}
              className="bg-primary text-white px-8 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-xl transition-all active:scale-95"
            >
              CLOSE VIEWER
            </Button>
          </Div>
        </Div>
      </Modal>

    </Div >

  );
};

export default ProductManagement;
