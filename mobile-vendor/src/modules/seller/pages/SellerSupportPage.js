import { Button, Div, P, Span } from "@/dom/elements";
import { Input } from "@/dom/forms";
import React, { useState, useEffect } from 'react';
import SellerPageHeader from "@/modules/seller/components/SellerPageHeader";
import { ChevronDown, ChevronUp, Search, HelpCircle } from "@/dom/lucide";
import { useSettings } from "@/core/context/SettingsContext";
import { motion, AnimatePresence } from "@/dom/motion";
import { BlurFade } from "@/components/ui/blur-fade";
import { cn } from "@/lib/utils";
import axiosInstance from "@/core/api/axios";

const SellerSupportPage = () => {
    useSettings();

    const [faqs, setFaqs] = useState([]);
    const [categories, setCategories] = useState([]);
    const [activeCategory, setActiveCategory] = useState('All');
    const [searchTerm, setSearchTerm] = useState('');

    useEffect(() => {
        const fetchFaqs = async () => {
            try {
                const response = await axiosInstance.get('/quick-commerce/public/faqs', {
                    params: { audience: 'seller' },
                });
                const data = response.data?.result ?? response.data;
                const list = Array.isArray(data?.items)
                    ? data.items
                    : Array.isArray(data?.results)
                      ? data.results
                      : [];
                setFaqs(list);

                const cats = new Set(list.map((f) => f.category).filter(Boolean));
                setCategories(['All', ...Array.from(cats)]);
            } catch (error) {
                console.error('Error fetching FAQs:', error);
            }
        };

        fetchFaqs();
    }, []);

    const filteredFaqs = faqs.filter((f) => {
        const matchesCategory = activeCategory === 'All' || f.category === activeCategory;
        const q = searchTerm.toLowerCase();
        const matchesSearch =
            String(f.question || '').toLowerCase().includes(q) ||
            String(f.answer || '').toLowerCase().includes(q);
        return matchesCategory && matchesSearch;
    });

    return (
        <Div className="space-y-4 px-3.5 max-w-5xl mx-auto w-full pb-20">
            <BlurFade delay={0.1}>
                <SellerPageHeader
                    title="Help Center & FAQs"
                    description="Find quick answers to common merchant queries, order flows, and payments."
                />
            </BlurFade>

            <BlurFade delay={0.2}>
                <Div className="bg-white rounded-xl shadow-xs border border-slate-200/80 p-3.5 space-y-4">
                    <Div className="flex flex-col justify-between gap-3 pb-3 border-b border-slate-100">
                        <Div className="relative group w-full">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 group-focus-within:text-red-500 transition-colors" />
                            <Input
                                type="text"
                                placeholder="Search FAQs..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full bg-slate-50/70 border border-slate-200 rounded-lg pl-9 pr-3 py-1.5 text-xs font-normal text-slate-900 outline-none focus:bg-white focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all placeholder:text-slate-400"
                            />
                        </Div>

                        {categories.length > 1 && (
                            <Div className="flex flex-wrap gap-1.5">
                                {categories.map((cat) => (
                                    <Button
                                        key={cat}
                                        onClick={() => setActiveCategory(cat)}
                                        className={cn(
                                            "px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer",
                                            activeCategory === cat
                                                ? "bg-primary text-white shadow-2xs font-semibold"
                                                : "bg-slate-100/80 text-slate-600 border border-slate-200/60",
                                        )}
                                    >
                                        {cat}
                                    </Button>
                                ))}
                            </Div>
                        )}
                    </Div>

                    <Div className="space-y-2.5">
                        {filteredFaqs.length > 0 ? (
                            filteredFaqs.map((faq) => (
                                <FAQItem
                                    key={faq._id || faq.id || faq.question}
                                    question={faq.question}
                                    answer={faq.answer}
                                />
                            ))
                        ) : (
                            <Div className="bg-slate-50/70 rounded-xl border border-dashed border-slate-200 px-4 py-10 flex flex-col items-center justify-center text-center">
                                <HelpCircle className="h-8 w-8 text-slate-300 mb-2" />
                                <P className="text-slate-700 font-semibold text-xs">No FAQs found.</P>
                                <P className="text-slate-500 text-[11px] mt-0.5 font-normal">
                                    Try adjusting your search or selecting a different category.
                                </P>
                            </Div>
                        )}
                    </Div>
                </Div>
            </BlurFade>
        </Div>
    );
};

const FAQItem = ({ question, answer }) => {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <Div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden transition-all shadow-2xs">
            <Button
                onClick={() => setIsOpen(!isOpen)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between text-left transition-colors cursor-pointer"
            >
                <Span className="font-semibold text-slate-900 text-xs">{question}</Span>
                {isOpen ? (
                    <ChevronUp className="h-4 w-4 text-primary shrink-0 ml-2" />
                ) : (
                    <ChevronDown className="h-4 w-4 text-slate-400 shrink-0 ml-2" />
                )}
            </Button>
            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden bg-slate-50/60 border-t border-slate-100"
                    >
                        <Div className="px-3.5 py-2.5 text-xs text-slate-600 font-normal leading-relaxed">
                            {answer}
                        </Div>
                    </motion.div>
                )}
            </AnimatePresence>
        </Div>
    );
};

export default SellerSupportPage;
