import { Button, Div, P, Span } from "@/dom/elements";
import { Option, Select } from "@/dom/forms";
import React from 'react';
import { ChevronLeft, ChevronRight } from "@/dom/lucide";
import { cn } from "@/lib/utils";

const PAGE_SIZE_OPTIONS = [10, 25, 50];

const Pagination = ({
    page,
    totalPages,
    total,
    pageSize,
    onPageChange,
    onPageSizeChange,
    loading = false,
    compact = false,
    className,
}) => {
    if (totalPages <= 1 && !onPageSizeChange) return null;

    const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
    const end = Math.min(page * pageSize, total);

    return (
        <Div className={cn("flex items-center justify-between gap-4", compact && "gap-2", className)}>
            <P className="ds-caption text-gray-500">
                Showing <Span className="font-semibold text-gray-900">{start}-{end}</Span> of {total}
            </P>
            <Div className="flex items-center gap-2">
                {onPageSizeChange && (
                    <Select
                        value={pageSize}
                        onChange={(e) => onPageSizeChange(Number(e.target.value))}
                        disabled={loading}
                        className={cn(
                            "rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-widest text-gray-600",
                            "focus:ring-2 focus:ring-primary/20 focus:outline-none disabled:opacity-50 cursor-pointer"
                        )}
                    >
                        {PAGE_SIZE_OPTIONS.map((size) => (
                            <Option key={size} value={size}>{size}</Option>
                        ))}
                    </Select>
                )}
                <Button
                    disabled={page <= 1 || loading}
                    onClick={() => onPageChange(page - 1)}
                    className={cn(
                        "inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[10px] font-semibold uppercase tracking-widest",
                        "bg-gray-50 text-gray-600 border border-gray-100",
                        "disabled:opacity-50 disabled:cursor-not-allowed"
                    )}
                >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                </Button>
                <Span className="px-3 text-[10px] font-semibold uppercase tracking-widest text-gray-500">
                    Page {page} {totalPages > 0 && `of ${totalPages}`}
                </Span>
                <Button
                    disabled={page >= totalPages || loading}
                    onClick={() => onPageChange(page + 1)}
                    className={cn(
                        "inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[10px] font-semibold uppercase tracking-widest",
                        "bg-gray-50 text-gray-600 border border-gray-100",
                        "disabled:opacity-50 disabled:cursor-not-allowed"
                    )}
                >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                </Button>
            </Div>
        </Div>
    );
};

export default Pagination;
