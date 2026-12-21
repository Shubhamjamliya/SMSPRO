import { Button as ElButton, Div, H3, H4, Label, P, Span } from "@/dom/elements";
import { Img } from "@/dom/media";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/dom/table";
import { Input as ElInput, Textarea } from "@/dom/forms";
import React, { useState, useEffect, useMemo } from 'react';
import SellerPageHeader from "@/modules/seller/components/SellerPageHeader";
import { useNavigate } from "@/dom/router";
import Card from "@/shared/components/ui/Card";
import Button from "@/shared/components/ui/Button";
import Badge from "@/shared/components/ui/Badge";
import Input from "@/shared/components/ui/Input";
import Pagination from "@/shared/components/ui/Pagination";
import {
    HiOutlineCube,
    HiOutlineExclamationTriangle,
    HiOutlineArchiveBoxXMark,
    HiOutlineArrowsUpDown,
    HiOutlineMagnifyingGlass,
    HiOutlineFunnel,
    HiOutlinePlus,
    HiOutlineMinus,
    HiOutlineArrowPath,
    HiOutlineClipboardDocumentList,
    HiOutlineXMark,
    HiOutlineCheck,
    HiOutlineCalendarDays
} from "@/dom/react-icons";
import { motion, AnimatePresence } from "@/dom/motion";
import { cn } from "@/lib/utils";
import { BlurFade } from "@/components/ui/blur-fade";
import { MagicCard } from "@/components/ui/magic-card";
import { sellerApi } from "@/modules/seller/services/sellerApi";
import { toast } from "@/dom/toast";

const getProductTotalStock = (product) => {
    const variants = Array.isArray(product.variants) ? product.variants : [];
    if (variants.length > 0) {
        return variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0);
    }
    return Number(product.stock) || 0;
};

const getVariantUnitPrice = (variant, product) => {
    const sale = Number(variant?.salePrice || 0);
    if (sale > 0) return sale;
    const price = Number(variant?.price || 0);
    if (price > 0) return price;

    const prodSale = Number(product?.salePrice || 0);
    if (prodSale > 0) return prodSale;
    return Number(product?.price || 0);
};

const formatMoney = (value) => {
    const amount = Number(value) || 0;
    return `₹${amount.toLocaleString('en-IN')}`;
};

const getVariantPriceLabel = (variant, product) => {
    const mrp = Number(variant?.price || 0) > 0
        ? Number(variant.price)
        : Number(product?.price || 0);
    const sale = Number(variant?.salePrice || 0) > 0
        ? Number(variant.salePrice)
        : (Number(product?.salePrice || 0) > 0 ? Number(product.salePrice) : 0);

    if (sale > 0 && mrp > 0 && sale < mrp) {
        return { primary: formatMoney(sale), secondary: formatMoney(mrp) };
    }
    if (sale > 0) return { primary: formatMoney(sale), secondary: null };
    if (mrp > 0) return { primary: formatMoney(mrp), secondary: null };
    return { primary: formatMoney(getVariantUnitPrice(variant, product)), secondary: null };
};

const getProductPriceLabel = (product) => {
    const mrp = Number(product?.price || 0);
    const sale = Number(product?.salePrice || 0);
    if (sale > 0 && mrp > 0 && sale < mrp) {
        return { primary: formatMoney(sale), secondary: formatMoney(mrp) };
    }
    if (sale > 0) return { primary: formatMoney(sale), secondary: null };
    return { primary: formatMoney(mrp), secondary: null };
};

const getProductStockValuation = (product) => {
    const variants = Array.isArray(product.variants) ? product.variants : [];
    if (variants.length > 0) {
        return variants.reduce(
            (sum, v) => sum + Math.max(0, Number(v.stock) || 0) * getVariantUnitPrice(v, product),
            0,
        );
    }
    const unit = Number(product.salePrice || 0) > 0
        ? Number(product.salePrice)
        : Number(product.price || 0);
    return getProductTotalStock(product) * unit;
};

const StockManagement = () => {
    const navigate = useNavigate();
    const [activeView, setActiveView] = useState('inventory'); // 'inventory' or 'history'
    const [searchTerm, setSearchTerm] = useState('');
    const [filterStatus, setFilterStatus] = useState('All');
    const [inventory, setInventory] = useState([]);
    const [history, setHistory] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
    const [selectedItem, setSelectedItem] = useState(null);
    const [adjustType, setAdjustType] = useState('Restock');
    const [adjustValue, setAdjustValue] = useState('');
    const [adjustNote, setAdjustNote] = useState('');
    const [selectedVariantId, setSelectedVariantId] = useState(null);

    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);

    const fetchInventory = async (silent = false, stockStatus) => {
        if (!silent) setIsLoading(true);
        try {
            const params = {};
            if (stockStatus === 'in') params.stockStatus = 'in';
            if (stockStatus === 'out') params.stockStatus = 'out';

            const res = await sellerApi.getProducts(params);
            if (res.data.success) {
                // Backend returns handleResponse(..., { items, page, limit, total, totalPages })
                const payload = res.data.result || {};
                const rawProducts = Array.isArray(payload.items)
                    ? payload.items
                    : (res.data.results || []);

                const safeProducts = Array.isArray(rawProducts) ? rawProducts : [];

                setInventory(
                    safeProducts.map(p => {
                        const stock = getProductTotalStock(p);
                        const threshold = p.lowStockAlert || 5;
                        return {
                            ...p,
                            id: p._id,
                            stock,
                            threshold,
                            status:
                                stock === 0
                                    ? 'Out of Stock'
                                    : (stock <= threshold ? 'Low Stock' : 'In Stock')
                        };
                    })
                );
            }
        } catch (error) {
            toast.error("Failed to load inventory");
        } finally {
            if (!silent) setIsLoading(false);
        }
    };

    const fetchHistory = async (silent = false) => {
        if (!silent) setIsLoading(true);
        try {
            const res = await sellerApi.getStockHistory();
            if (res.data.success) {
                setHistory(res.data.result || []);
            }
        } catch (error) {
            toast.error("Failed to load stock history");
        } finally {
            if (!silent) setIsLoading(false);
        }
    };

    useEffect(() => {
        if (activeView === 'inventory') {
            let stockStatusParam;
            if (filterStatus === 'In Stock') stockStatusParam = 'in';
            else if (filterStatus === 'Out of Stock') stockStatusParam = 'out';
            else stockStatusParam = undefined; // All / Low Stock -> no backend filter
            fetchInventory(false, stockStatusParam);
        } else {
            fetchHistory();
        }
    }, [activeView, filterStatus]);

    const stats = useMemo(() => [
        { label: 'Total Inventory', value: inventory.reduce((acc, item) => acc + item.stock, 0), icon: HiOutlineCube, color: 'text-primary', bg: 'bg-primary/5', status: 'All' },
        { label: 'Low Stock Items', value: inventory.filter(i => i.stock > 0 && i.stock <= i.threshold).length, icon: HiOutlineExclamationTriangle, color: 'text-amber-600', bg: 'bg-amber-50', status: 'Low Stock' },
        { label: 'Out of Stock', value: inventory.filter(i => i.stock === 0).length, icon: HiOutlineArchiveBoxXMark, color: 'text-rose-600', bg: 'bg-rose-50', status: 'Out of Stock' },
        { label: 'Stock Valuation', value: `₹${inventory.reduce((acc, item) => acc + getProductStockValuation(item), 0).toLocaleString()}`, icon: HiOutlineArrowsUpDown, color: 'text-emerald-600', bg: 'bg-emerald-50', status: 'In Stock' }
    ], [inventory]);

    const filteredInventory = useMemo(() => {
        const term = searchTerm.toLowerCase();
        return inventory.filter(item => {
            const matchesSearch =
                item.name.toLowerCase().includes(term) ||
                (item.sku || '').toString().toLowerCase().includes(term);
            const matchesStatus = filterStatus === 'All' || item.status === filterStatus;
            return matchesSearch && matchesStatus;
        });
    }, [inventory, searchTerm, filterStatus]);

    const handleFullAdjustment = async () => {
        const value = parseInt(adjustValue);
        if (isNaN(value) || value <= 0) {
            toast.error("Please enter a valid quantity");
            return;
        }

        try {
            const payload = {
                productId: selectedItem.id,
                type: adjustType === 'Restock' ? 'Restock' : 'Correction',
                quantity: adjustType === 'Restock' ? value : -value,
                note: adjustNote
            };
            if (selectedVariantId) {
                payload.variantId = selectedVariantId;
            }
            const res = await sellerApi.adjustStock(payload);

            if (res.data.success) {
                toast.success("Stock adjusted successfully");
                setIsAdjustModalOpen(false);
                fetchInventory(true);
            }
        } catch (error) {
            toast.error(error.response?.data?.message || "Failed to adjust stock");
        }
    };

    const openAdjustModal = (item) => {
        setSelectedItem(item);
        setAdjustValue('');
        setAdjustNote('');
        if (item.variants && item.variants.length > 0) {
            setSelectedVariantId(item.variants[0].id || item.variants[0]._id);
        } else {
            setSelectedVariantId(null);
        }
        setIsAdjustModalOpen(true);
    };

    if (isLoading && inventory.length === 0 && history.length === 0) {
        return <Div className="flex items-center justify-center h-screen font-black text-slate-600">LOADING STOCK DATA...</Div>;
    }

    return (
        <Div className="space-y-6 pb-16">
            <BlurFade delay={0.1}>
                <SellerPageHeader
                    title="Stock Management"
                    badge={
                        <Badge variant="warning" className="text-[9px] px-1.5 py-0 font-bold tracking-wider uppercase bg-amber-100 text-amber-700">
                            Inventory Control
                        </Badge>
                    }
                    description="Monitor stock levels, manage restocks, and track movements."
                />
            </BlurFade>

            {activeView === 'inventory' ? (
                <>
                    {/* Quick Stats */}
                    <Div className="grid grid-cols-2 gap-4">
                        {stats.map((stat, i) => (
                            <BlurFade key={i} delay={0.1 + (i * 0.05)}>
                                <Div onClick={() => setFilterStatus(stat.status)} className="cursor-pointer">
                                    <MagicCard
                                        className="border-none shadow-sm ring-1 ring-slate-100 p-0 overflow-hidden group bg-white"
                                        gradientColor="#f8fafc"
                                    >
                                        <Div className="flex items-center gap-3 p-4 relative z-10">
                                            <Div className={cn("h-10 w-10 rounded-xl flex items-center justify-center transition-transform duration-300 shadow-sm", stat.bg, stat.color)}>
                                                <stat.icon className="h-5 w-5" />
                                            </Div>
                                            <Div>
                                                <P className="text-[10px] font-bold text-slate-600 uppercase tracking-widest">{stat.label}</P>
                                                <H4 className="text-xl font-black text-slate-900 tracking-tight">{stat.value}</H4>
                                            </Div>
                                        </Div>
                                    </MagicCard>
                                </Div>
                            </BlurFade>
                        ))}
                    </Div>

                    <BlurFade delay={0.3}>
                        <Card className="border-none shadow-xl shadow-slate-200/50 overflow-hidden rounded-3xl">
                            {/* Toolbox */}
                            <Div className="p-4 border-b border-slate-50 flex flex-col gap-3 bg-slate-50/30">
                                <Div className="relative w-full">
                                    <HiOutlineMagnifyingGlass className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-600" />
                                    <Input
                                        placeholder="Search by product name or SKU..."
                                        className="pl-10 pr-4 py-2.5 rounded-2xl border-none ring-1 ring-slate-200 bg-white focus:ring-2 focus:ring-primary/20 transition-all text-xs font-semibold"
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                    />
                                </Div>
                                <Div className="flex items-center justify-between gap-2 flex-wrap">
                                    <Div className="flex bg-slate-100 p-1 rounded-2xl border border-slate-200 shadow-sm">
                                        {['All', 'In Stock', 'Out of Stock'].map((status) => (
                                            <ElButton
                                                key={status}
                                                onClick={() => {
                                                    setFilterStatus(status);
                                                    setPage(1);
                                                }}
                                                className={cn(
                                                    "px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all",
                                                    filterStatus === status
                                                        ? "bg-white text-slate-900 shadow-md"
                                                        : "text-slate-600"
                                                )}
                                            >
                                                {status}
                                            </ElButton>
                                        ))}
                                    </Div>
                                    <Button
                                        onClick={() => navigate('/seller/products/add')}
                                        className="rounded-xl px-4 py-2 text-[10px] font-bold shadow-lg shadow-primary/20"
                                    >
                                        <HiOutlinePlus className="h-4 w-4 mr-1.5" />
                                        ADD PRODUCT
                                    </Button>
                                </Div>
                            </Div>

                            {/* Mobile Card List */}
                            <Div className="divide-y divide-slate-50">
                                {filteredInventory.length === 0 ? (
                                    <Div className="px-6 py-10 text-center text-slate-600 text-xs font-black tracking-widest uppercase">
                                        No products found for this filter.
                                    </Div>
                                ) : filteredInventory
                                    .slice((page - 1) * pageSize, page * pageSize)
                                    .map((item) => (
                                        <Div key={item.id} className="flex items-center gap-3 p-3 transition-colors">
                                            <Div className="h-12 w-12 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600 overflow-hidden shrink-0">
                                                {item.mainImage ? (
                                                    <Img src={item.mainImage} alt={item.name} className="h-full w-full object-cover" />
                                                ) : (
                                                    <HiOutlineCube className="h-6 w-6" />
                                                )}
                                            </Div>
                                            <Div className="flex-1 min-w-0">
                                                <P className="text-sm font-black text-slate-900 truncate">{item.name}</P>
                                                <Div className="flex flex-col gap-1.5 mt-2">
                                                    {item.variants && item.variants.length > 0 ? (
                                                        item.variants.map((v, idx) => {
                                                            const priceLabel = getVariantPriceLabel(v, item);
                                                            return (
                                                            <Div key={v.id || v._id || idx} className="flex items-center justify-between gap-2 text-[10px] bg-slate-50 px-2 py-1 rounded">
                                                                <Span className="font-bold text-slate-600 truncate mr-1">{v.name}</Span>
                                                                <Div className="flex items-center gap-2 shrink-0">
                                                                    <Span className="font-black text-slate-900">
                                                                        {priceLabel.primary}
                                                                        {priceLabel.secondary ? (
                                                                            <Span className="ml-1 font-semibold text-slate-400 line-through">{priceLabel.secondary}</Span>
                                                                        ) : null}
                                                                    </Span>
                                                                    <Span className={cn("font-black", Number(v.stock) <= item.threshold ? "text-rose-600" : "text-emerald-600")}>
                                                                        {v.stock} u
                                                                    </Span>
                                                                </Div>
                                                            </Div>
                                                            );
                                                        })
                                                    ) : (
                                                        <Div className="flex items-center gap-2 flex-wrap">
                                                            <Span className={cn(
                                                                "text-[10px] font-bold px-1.5 py-0.5 rounded",
                                                                item.stock <= item.threshold ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-600"
                                                            )}>
                                                                {item.stock} units
                                                            </Span>
                                                            <Badge
                                                                variant={item.status === 'In Stock' ? 'success' : 'destructive'}
                                                                className="text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-lg"
                                                            >
                                                                {item.status}
                                                            </Badge>
                                                        </Div>
                                                    )}
                                                </Div>
                                                {!(item.variants && item.variants.length > 0) ? (
                                                    (() => {
                                                        const priceLabel = getProductPriceLabel(item);
                                                        return (
                                                            <P className="text-xs font-bold text-slate-900 mt-2">
                                                                {priceLabel.primary}
                                                                {priceLabel.secondary ? (
                                                                    <Span className="ml-1.5 text-[10px] font-semibold text-slate-400 line-through">{priceLabel.secondary}</Span>
                                                                ) : null}
                                                            </P>
                                                        );
                                                    })()
                                                ) : null}
                                            </Div>
                                            <ElButton
                                                onClick={() => openAdjustModal(item)}
                                                className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-bold transition-colors shrink-0"
                                            >
                                                Adjust
                                            </ElButton>
                                        </Div>
                                    ))}
                            </Div>

                            {/* Desktop Stock Table */}
                            <Div className="hidden overflow-x-auto">
                                <Table className="w-full text-left">
                                    <Thead>
                                        <Tr className="bg-slate-50/50 border-b border-slate-100">
                                            <Th className="px-6 py-4 text-xs font-black text-slate-600 uppercase tracking-widest">Product Information</Th>
                                            <Th className="px-6 py-4 text-xs font-black text-slate-600 uppercase tracking-widest">Inventory Capacity</Th>
                                            <Th className="px-6 py-4 text-xs font-black text-slate-600 uppercase tracking-widest">Stock Health</Th>
                                            <Th className="px-6 py-4 text-xs font-black text-slate-600 uppercase tracking-widest">Price</Th>
                                            <Th className="px-6 py-4 text-xs font-black text-slate-600 uppercase tracking-widest text-right whitespace-nowrap">Actions</Th>
                                        </Tr>
                                    </Thead>
                                    <Tbody className="divide-y divide-slate-50">
                                        {filteredInventory.length === 0 ? (
                                            <Tr>
                                                <Td
                                                    colSpan={5}
                                                    className="px-6 py-10 text-center text-slate-600 text-xs font-black tracking-widest uppercase"
                                                >
                                                    No products found for this filter.
                                                </Td>
                                            </Tr>
                                        ) : (
                                            <AnimatePresence>
                                                {filteredInventory
                                                    .slice((page - 1) * pageSize, page * pageSize)
                                                    .map((item) => (
                                                        <motion.tr
                                                            key={item.id}
                                                            initial={{ opacity: 0 }}
                                                            animate={{ opacity: 1 }}
                                                            exit={{ opacity: 0 }}
                                                            className="group transition-all cursor-default"
                                                        >
                                                            <Td className="px-6 py-5">
                                                                <Div className="flex items-center gap-4 group">
                                                                    <Div className="h-12 w-12 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 transition-transform overflow-hidden">
                                                                        {item.mainImage ? (
                                                                            <Img src={item.mainImage} alt={item.name} className="h-full w-full object-cover" />
                                                                        ) : (
                                                                            <HiOutlineCube className="h-6 w-6" />
                                                                        )}
                                                                    </Div>
                                                                    <Div>
                                                                        <H4 className="text-sm font-black text-slate-900 transition-colors">
                                                                            {item.name}
                                                                        </H4>
                                                                        <P className="text-[10px] text-slate-600 font-bold uppercase tracking-widest">
                                                                            Product Code: {item.sku || 'N/A'}
                                                                        </P>
                                                                    </Div>
                                                                </Div>
                                                            </Td>
                                                            <Td className="px-6 py-5">
                                                                <Div className="flex items-center gap-2">
                                                            <Div className="flex flex-col gap-1.5 w-full">
                                                                {item.variants && item.variants.length > 0 ? (
                                                                    item.variants.map((v, idx) => (
                                                                        <Div key={v.id || v._id || idx} className="flex items-center gap-6 text-[11px] w-fit">
                                                                            <Span className="font-bold text-slate-600 truncate min-w-[80px]">{v.name}</Span>
                                                                            <Span className={cn("font-black shrink-0", Number(v.stock) <= item.threshold ? "text-rose-600" : "text-slate-900")}>
                                                                                {v.stock} units
                                                                            </Span>
                                                                        </Div>
                                                                    ))
                                                                ) : (
                                                                    <Div className="flex flex-col">
                                                                        <Span
                                                                            className={cn(
                                                                                "text-sm font-black",
                                                                                item.stock <= item.threshold ? "text-rose-600" : "text-slate-900"
                                                                            )}
                                                                        >
                                                                            {item.stock} units
                                                                        </Span>
                                                                        {item.stock <= item.threshold && (
                                                                            <Span className="text-[9px] font-bold text-rose-500 bg-rose-50 px-1.5 py-0.5 rounded w-fit mt-0.5">
                                                                                Low Stock
                                                                            </Span>
                                                                        )}
                                                                    </Div>
                                                                )}
                                                            </Div>
                                                                </Div>
                                                            </Td>
                                                            <Td className="px-6 py-5">
                                                                <Badge
                                                                    variant={item.status === 'In Stock' ? 'success' : 'destructive'}
                                                                    className="text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg"
                                                                >
                                                                    {item.status}
                                                                </Badge>
                                                            </Td>
                                                            <Td className="px-6 py-5">
                                                                {item.variants && item.variants.length > 0 ? (
                                                                    <Div className="flex flex-col gap-1.5">
                                                                        {item.variants.map((v, idx) => {
                                                                            const priceLabel = getVariantPriceLabel(v, item);
                                                                            return (
                                                                                <Div key={v.id || v._id || idx} className="text-[11px] leading-tight">
                                                                                    <P className="font-bold text-slate-500 truncate max-w-[120px]">{v.name}</P>
                                                                                    <P className="font-black text-slate-900">
                                                                                        {priceLabel.primary}
                                                                                        {priceLabel.secondary ? (
                                                                                            <Span className="ml-1.5 text-[10px] font-semibold text-slate-400 line-through">
                                                                                                {priceLabel.secondary}
                                                                                            </Span>
                                                                                        ) : null}
                                                                                    </P>
                                                                                </Div>
                                                                            );
                                                                        })}
                                                                    </Div>
                                                                ) : (
                                                                    (() => {
                                                                        const priceLabel = getProductPriceLabel(item);
                                                                        return (
                                                                            <P className="text-sm font-black text-slate-900">
                                                                                {priceLabel.primary}
                                                                                {priceLabel.secondary ? (
                                                                                    <Span className="ml-1.5 text-[10px] font-semibold text-slate-400 line-through">
                                                                                        {priceLabel.secondary}
                                                                                    </Span>
                                                                                ) : null}
                                                                            </P>
                                                                        );
                                                                    })()
                                                                )}
                                                            </Td>
                                                            <Td className="px-6 py-5 text-right">
                                                                <ElButton
                                                                    onClick={() => openAdjustModal(item)}
                                                                    className="px-4 py-2 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold transition-colors"
                                                                >
                                                                    Adjust Stock
                                                                </ElButton>
                                                            </Td>
                                                        </motion.tr>
                                                    ))}
                                            </AnimatePresence>
                                        )}
                                    </Tbody>
                                </Table>
                            </Div>
                        </Card>
                    </BlurFade>

                    <Div className="mt-4">
                        <Pagination
                            page={page}
                            totalPages={Math.ceil(filteredInventory.length / pageSize) || 1}
                            total={filteredInventory.length}
                            pageSize={pageSize}
                            onPageChange={(p) => setPage(p)}
                            onPageSizeChange={(newSize) => {
                                setPageSize(newSize);
                                setPage(1);
                            }}
                            loading={isLoading}
                        />
                    </Div>
                </>
            ) : (
                /* History View */
                <BlurFade delay={0.2}>
                    <Card className="border-none shadow-xl shadow-slate-200/50 rounded-3xl p-0 overflow-hidden">
                        <Div className="p-6 border-b border-slate-50 flex items-center justify-between bg-slate-50/20">
                            <Div>
                                <H3 className="text-base font-black text-slate-900">Inventory Movement Log</H3>
                                <P className="text-sm text-slate-600 font-medium">Audit trail for all stock adjustments and sales.</P>
                            </Div>
                        </Div>
                        <Div className="divide-y divide-slate-50">
                            {history.length === 0 ? (
                                <Div className="p-6 text-center text-slate-600 font-black uppercase tracking-widest">No history found</Div>
                            ) : history.map((log) => (
                                <Div key={log._id} className="p-6 transition-colors flex items-center justify-between group">
                                    <Div className="flex items-center gap-5">
                                        <Div className={cn(
                                            "h-12 w-12 rounded-2xl flex items-center justify-center shadow-sm",
                                            log.type === 'Restock' ? "bg-emerald-50 text-emerald-600" :
                                                log.type === 'Sale' ? "bg-primary/5 text-primary" : "bg-rose-50 text-rose-600"
                                        )}>
                                            {log.type === 'Restock' ? <HiOutlinePlus className="h-6 w-6" /> :
                                                log.type === 'Sale' ? <HiOutlineCube className="h-6 w-6" /> : <HiOutlineMinus className="h-6 w-6" />}
                                        </Div>
                                        <Div>
                                            <Div className="flex items-center gap-2">
                                                <H4 className="text-sm font-black text-slate-900">{log.product?.name || 'Unknown Product'}</H4>
                                                <Badge className={cn(
                                                    "text-[9px] font-bold px-1.5 py-0",
                                                    log.type === 'Restock' ? "bg-emerald-100 text-emerald-700" :
                                                        log.type === 'Sale' ? "bg-primary/10 text-primary" : "bg-rose-100 text-rose-700"
                                                )}>
                                                    {log.type.toUpperCase()}
                                                </Badge>
                                            </Div>
                                            <P className="text-[11px] text-slate-600 font-semibold mt-1">Note: {log.note || 'N/A'}</P>
                                        </Div>
                                    </Div>
                                    <Div className="text-right">
                                        <Div className={cn(
                                            "text-lg font-black tracking-tight mb-0.5",
                                            log.quantity > 0 ? "text-emerald-600" : "text-rose-600"
                                        )}>
                                            {log.quantity > 0 ? `+${log.quantity}` : log.quantity}
                                        </Div>
                                        <Div className="flex items-center justify-end gap-1.5 text-[10px] font-bold text-slate-600">
                                            <HiOutlineCalendarDays className="h-3.5 w-3.5" />
                                            {new Date(log.createdAt).toLocaleDateString()} • {new Date(log.createdAt).toLocaleTimeString()}
                                        </Div>
                                    </Div>
                                </Div>
                            ))}
                        </Div>
                    </Card>
                </BlurFade>
            )}

            {/* Advanced Adjustment Modal */}
            <AnimatePresence>
                {isAdjustModalOpen && selectedItem && (
                    <Div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm"
                            onClick={() => setIsAdjustModalOpen(false)}
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 10 }}
                            className="w-full max-w-md relative z-10 bg-white rounded-3xl shadow-2xl overflow-hidden"
                        >
                            <Div className="p-6 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
                                <Div className="flex items-center gap-3">
                                    <Div className="h-10 w-10 bg-slate-900 text-white rounded-xl flex items-center justify-center shadow-lg shadow-slate-900/20">
                                        <HiOutlineArrowsUpDown className="h-5 w-5" />
                                    </Div>
                                    <Div>
                                        <H3 className="text-base font-black text-slate-900">Adjust Inventory</H3>
                                        <P className="text-[10px] font-bold text-slate-600 uppercase tracking-widest leading-none mt-1">Update product stock</P>
                                    </Div>
                                </Div>
                                <ElButton onClick={() => setIsAdjustModalOpen(false)} className="p-2 rounded-full transition-colors text-slate-600">
                                    <HiOutlineXMark className="h-5 w-5" />
                                </ElButton>
                            </Div>

                            <Div className="p-5 space-y-6">
                                <Div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex items-center gap-4">
                                    <Div className="h-12 w-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-600 overflow-hidden">
                                        {selectedItem.mainImage ? (
                                            <Img src={selectedItem.mainImage} alt="" className="h-full w-full object-cover" />
                                        ) : <HiOutlineCube className="h-6 w-6" />}
                                    </Div>
                                    <Div>
                                        <H4 className="text-sm font-black text-slate-900">{selectedItem.name}</H4>
                                        <P className="text-[10px] font-bold text-slate-600 mt-0.5">CURRENT STOCK: <Span className="text-slate-900 font-black">
                                            {selectedVariantId
                                                ? selectedItem.variants?.find(v => (v.id || v._id) === selectedVariantId)?.stock || 0
                                                : selectedItem.stock} UNITS
                                        </Span></P>
                                    </Div>
                                </Div>

                                <Div className="space-y-4">
                                    {selectedItem.variants && selectedItem.variants.length > 0 && (
                                        <Div className="space-y-1.5">
                                            <Label className="text-xs font-black text-slate-600 uppercase tracking-widest ml-1">Select Variant</Label>
                                            <Div className="grid grid-cols-2 gap-2 max-h-32 overflow-y-auto pr-1 no-scrollbar">
                                                {selectedItem.variants.map(v => {
                                                    const vId = v.id || v._id;
                                                    return (
                                                        <ElButton
                                                            key={vId}
                                                            type="button"
                                                            onClick={() => setSelectedVariantId(vId)}
                                                            className={cn(
                                                                "p-2 rounded-xl text-xs font-bold border transition-all text-left",
                                                                selectedVariantId === vId
                                                                    ? "bg-primary/10 border-primary text-primary"
                                                                    : "bg-slate-50 border-slate-200 text-slate-600"
                                                            )}
                                                        >
                                                            <Div className="truncate">{v.name}</Div>
                                                            <Div className="text-[10px] opacity-80 mt-0.5">{v.stock} in stock</Div>
                                                        </ElButton>
                                                    );
                                                })}
                                            </Div>
                                        </Div>
                                    )}
                                    <Div className="flex p-1 bg-slate-100 rounded-2xl border border-slate-200">
                                        {['Restock', 'Remove'].map((type) => (
                                            <ElButton
                                                key={type}
                                                onClick={() => setAdjustType(type)}
                                                className={cn(
                                                    "flex-1 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all",
                                                    adjustType === type
                                                        ? "bg-white text-slate-900 shadow-md"
                                                        : "text-slate-600"
                                                )}
                                            >
                                                {type}
                                            </ElButton>
                                        ))}
                                    </Div>

                                    <Div className="space-y-1.5">
                                        <Label className="text-xs font-black text-slate-600 uppercase tracking-widest ml-1">Quantity Change</Label>
                                        <Div className="relative group">
                                            <Div className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-black text-slate-600">#</Div>
                                            <ElInput
                                                type="number"
                                                value={adjustValue}
                                                onChange={(e) => setAdjustValue(e.target.value)}
                                                className="w-full pl-10 pr-4 py-4 bg-slate-50 border-none rounded-2xl text-2xl font-black text-slate-900 focus:ring-2 focus:ring-primary/20 transition-all outline-none"
                                                placeholder="0"
                                            />
                                        </Div>
                                    </Div>

                                    <Div className="space-y-1.5">
                                        <Label className="text-xs font-black text-slate-600 uppercase tracking-widest ml-1">Internal Note (Optional)</Label>
                                        <Textarea
                                            value={adjustNote}
                                            onChange={(e) => setAdjustNote(e.target.value)}
                                            className="w-full px-4 py-3 bg-slate-50 border-none rounded-2xl text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-primary/20 transition-all outline-none resize-none h-20"
                                            placeholder="Reason for adjustment..."
                                        />
                                    </Div>
                                </Div>
                            </Div>

                            <Div className="p-6 bg-slate-50 border-t border-slate-100 flex gap-3">
                                <Button
                                    onClick={() => setIsAdjustModalOpen(false)}
                                    variant="outline"
                                    className="flex-1 py-4 text-xs font-bold rounded-2xl bg-white"
                                >
                                    CANCEL
                                </Button>
                                <Button
                                    onClick={handleFullAdjustment}
                                    className="flex-1 py-4 text-xs font-bold rounded-2xl shadow-xl shadow-primary/20"
                                >
                                    SAVE CHANGES
                                </Button>
                            </Div>
                        </motion.div>
                    </Div>
                )}
            </AnimatePresence>
        </Div>
    );
};

export default StockManagement;
