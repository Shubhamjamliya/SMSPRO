import { Div, Label, P } from "@/dom/elements";
import React from 'react';
import { Input as ShadcnInput } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const Input = React.forwardRef(({ label, error, helperText, className, ...props }, ref) => {
    return (
        <Div className="w-full space-y-1">
            {label && <Label className="block text-sm font-medium text-gray-700">{label}</Label>}
            <ShadcnInput
                className={cn(
                    error && 'border-destructive',
                    className
                )}
                ref={ref}
                {...props}
            />
            {error && <P className="text-xs text-destructive">{error}</P>}
            {helperText && !error && <P className="text-xs text-muted-foreground">{helperText}</P>}
        </Div>
    );
});

Input.displayName = 'Input';

export default Input;

