import { Button, Div, H3, P, Span } from "@/dom/elements";
import { Input, Option, Select } from "@/dom/forms";
import { Img } from "@/dom/media";
import React, { useState, useEffect, useCallback } from "react";
import { Search, Loader2, X, ChevronLeft, ChevronRight, Image as ImageIcon } from "@/dom/lucide";
import { mediaAPI } from "@/services/api";

export default function ReusableImageLibraryModal({
  isOpen,
  onClose,
  onSelect,
  initialCategory = "",
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Debounced search logic or fetch trigger
  const fetchImages = useCallback(async () => {
    if (!isOpen) return;
    try {
      setLoading(true);
      setError(null);

      const params = {
        page,
        limit: 10,
        category: selectedCategory === "all" ? "" : selectedCategory,
        search: searchTerm,
      };

      const response = await mediaAPI.getSharedMedia(params);
      if (response?.data?.success) {
        setImages(response.data.data.items || []);
        setTotalPages(response.data.data.pagination?.pages || 1);
      } else {
        throw new Error(response?.data?.message || "Failed to load images");
      }
    } catch (err) {
      console.error("Failed to load library images:", err);
      setError("Failed to load image library. Please try again.");
      setImages([]);
    } finally {
      setLoading(false);
    }
  }, [isOpen, page, selectedCategory, searchTerm]);

  useEffect(() => {
    if (isOpen) {
      fetchImages();
    }
  }, [fetchImages, isOpen]);

  // Reset page when category or search changes
  useEffect(() => {
    setPage(1);
  }, [selectedCategory, searchTerm]);

  // Sync category if initialCategory changes
  useEffect(() => {
    if (initialCategory) {
      setSelectedCategory(initialCategory);
    }
  }, [initialCategory]);

  if (!isOpen) return null;

  return (
    <Div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <Div className="bg-white rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl border border-gray-100 animate-in fade-in zoom-in duration-200">

        {/* Header */}
        <Div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gradient-to-r from-red-50 to-red-100/50">
          <Div>
            <H3 className="text-lg font-bold text-gray-900">Choose Food Image</H3>
            <P className="text-xs text-gray-500 mt-0.5">Select a high-quality pre-approved template for your dish</P>
          </Div>
          <Button
            onClick={onClose}
            className="p-2 rounded-lg text-gray-400 transition-colors shadow-sm"
          >
            <X className="w-5 h-5" />
          </Button>
        </Div>

        {/* Filter and Search Bar */}
        <Div className="p-4 bg-gray-50 border-b border-gray-100 flex flex-col gap-3">
          {/* Search Input */}
          <Div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              type="text"
              placeholder="Search pizza, burger, pasta..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition-all shadow-sm"
            />
          </Div>

          {/* Category Filter dropdown */}
          <Div className="flex gap-2">
            <Select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-2 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition-all shadow-sm cursor-pointer"
            >
              <Option value="all">All Categories</Option>
              {initialCategory && initialCategory !== "Select category" && (
                <Option value={initialCategory}>{initialCategory} (Current)</Option>
              )}
              <Option value="Pizza">Pizza</Option>
              <Option value="Burger">Burger</Option>
              <Option value="Desserts">Desserts</Option>
              <Option value="Beverages">Beverages</Option>
              <Option value="Main Course">Main Course</Option>
            </Select>
          </Div>
        </Div>

        {/* Modal Content / Image Grid */}
        <Div className="flex-1 overflow-y-auto p-6 min-h-[250px]">
          {error ? (
            /* Fallback State (Api failure) */
            <Div className="flex flex-col items-center justify-center h-full text-center py-8">
              <Div className="w-12 h-12 bg-red-50 rounded-full flex items-center justify-center text-red-500 mb-3">
                <X className="w-6 h-6" />
              </Div>
              <P className="text-sm font-semibold text-gray-900">{error}</P>
              <P className="text-xs text-gray-500 mt-1">Please close the library and upload your own file instead.</P>
              <Button
                onClick={fetchImages}
                className="mt-4 px-4 py-2 bg-red-50 text-red-600 rounded-xl text-xs font-semibold transition-all border border-red-200"
              >
                Retry Loading
              </Button>
            </Div>
          ) : loading ? (
            /* Loading State */
            <Div className="flex items-center justify-center h-full py-12">
              <Loader2 className="w-8 h-8 text-red-500 animate-spin" />
            </Div>
          ) : images.length === 0 ? (
            /* Friendly Empty State */
            <Div className="flex flex-col items-center justify-center h-full text-center py-8">
              <Div className="w-12 h-12 bg-red-50 rounded-full flex items-center justify-center text-red-500 mb-3">
                <ImageIcon className="w-6 h-6" />
              </Div>
              <P className="text-sm font-semibold text-gray-900">No images found</P>
              <P className="text-xs text-gray-500 mt-1">Try changing your search terms or category filter.</P>
              <P className="text-xs text-gray-500 font-semibold mt-2">Or close this modal and upload your own image.</P>
            </Div>
          ) : (
            /* Image Grid */
            <Div className="grid grid-cols-2 gap-4">
              {images.map((item) => (
                <Div
                  key={item._id || item.id}
                  onClick={() => onSelect(item)}
                  className="group relative aspect-square rounded-xl overflow-hidden border border-gray-100 shadow-sm cursor-pointer active:scale-95 transition-all"
                >
                  <Img
                    src={item.thumbnailUrl || item.url}
                    alt={item.tags?.join(", ") || "Shared Food"}
                    className="w-full h-full object-cover transition-transform duration-300"
                    loading="lazy"
                  />
                  {/* Category overlay label */}
                  {item.category && (
                    <Span className="absolute bottom-2 left-2 bg-black/60 text-white text-[10px] px-2 py-0.5 rounded-full backdrop-blur-sm">
                      {item.category}
                    </Span>
                  )}
                  {/* Hover check effect */}
                  <Div className="absolute inset-0 bg-red-500/10 opacity-0 transition-opacity flex items-center justify-center" />
                </Div>
              ))}
            </Div>
          )}
        </Div>

        {/* Footer / Pagination Controls */}
        {!loading && !error && images.length > 0 && (
          <Div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between bg-gray-50">
            <Span className="text-xs text-gray-500 font-medium">
              Page {page} of {totalPages}
            </Span>
            <Div className="flex gap-2">
              <Button
                disabled={page <= 1}
                onClick={() => setPage(p => Math.max(1, p - 1))}
                className="p-1.5 border border-gray-200 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm bg-white"
              >
                <ChevronLeft className="w-4 h-4 text-gray-600" />
              </Button>
              <Button
                disabled={page >= totalPages}
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                className="p-1.5 border border-gray-200 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm bg-white"
              >
                <ChevronRight className="w-4 h-4 text-gray-600" />
              </Button>
            </Div>
          </Div>
        )}

      </Div>
    </Div>
  );
}
