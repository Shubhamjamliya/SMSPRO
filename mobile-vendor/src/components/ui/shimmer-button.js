// @native
import { Div } from "@/dom/elements";
import React from "react";
import { cn } from "@/lib/utils";
import { motion } from "@/dom/motion";

const ShimmerButton = React.forwardRef(
    (
        {
            shimmerColor, // eslint-disable-line no-unused-vars -- the sweeping light needs a conic mask, which Android views lack
            background = "orange-500",
            className,
            children,
            ...props
        },
        ref,
    ) => {
        return (
            <motion.button
                style={{ background, borderRadius: 100 }}
                className={cn(
                    "group relative z-0 flex cursor-pointer items-center justify-center overflow-hidden whitespace-nowrap border border-white/10 px-6 py-3 text-white",
                    "active:scale-95",
                    className,
                )}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                ref={ref}
                {...props}
            >
                {children}

                {/* Highlight */}
                <Div
                    className={cn(
                        "absolute inset-0",
                        "rounded-2xl px-4 py-1.5 text-sm font-medium shadow-[inset_0_-8px_10px_#ffffff1f]",
                        "transform-gpu transition-all duration-300 ease-in-out",
                        "group-active:shadow-[inset_0_-10px_10px_#ffffff3f]",
                    )}
                />

            </motion.button>
        );
    },
);

ShimmerButton.displayName = "ShimmerButton";

export default ShimmerButton;
