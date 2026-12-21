import { document, window } from "@/dom/browser";
import { Div } from "@/dom/elements";
import React from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const Modal = ({ isOpen, onClose, title, children, footer, size = 'md', accent = true }) => {
    const sizes = {
        sm: '',
        md: '',
        lg: '',
        xl: '',
        full: 'h-[95vh]',
    };

    React.useEffect(() => {
        if (isOpen) {
            const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
            document.body.style.overflow = 'hidden';
            document.body.style.paddingRight = `${scrollbarWidth}px`;
        } else {
            document.body.style.overflow = '';
            document.body.style.paddingRight = '';
        }
        return () => {
            document.body.style.overflow = '';
            document.body.style.paddingRight = '';
        };
    }, [isOpen]);
    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className={cn("overflow-hidden p-0", sizes[size])}>
                <DialogHeader
                  className={cn(
                    "px-6 pt-3 pb-2 border-b",
                    accent
                      ? "border-primary/15 bg-primary/5"
                      : "border-gray-100/50 bg-gray-50/10"
                  )}
                >
                    <DialogTitle
                      className={cn(
                        "text-2xl font-semibold",
                        accent ? "text-slate-900" : "text-gray-900"
                      )}
                    >
                      {title}
                    </DialogTitle>
                    <DialogDescription className="sr-only">Modal content</DialogDescription>
                </DialogHeader>

                <Div
                    className="px-6 pt-3 pb-5 max-h-[80vh] overflow-y-auto overscroll-contain touch-pan-y"
                    tabIndex={0}
                    onWheel={(e) => e.stopPropagation()}
                    onTouchMove={(e) => e.stopPropagation()}
                >
                    {children}
                </Div>

                {footer && (
                    <DialogFooter className={cn(
                      "px-6 py-4 border-t gap-3",
                      accent ? "bg-primary/5 border-primary/10" : "bg-gray-50/30 border-gray-100/50"
                    )}>
                        {footer}
                    </DialogFooter>
                )}
            </DialogContent>
        </Dialog>
    );
};

export default Modal;

