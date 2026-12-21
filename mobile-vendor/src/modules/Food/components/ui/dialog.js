// @native Radix dialog → native modal.
import { Div } from "@/dom/elements";
import { DialogHeading, DialogPanel, DialogText, OpenClose, OpenRoot, OpenTrigger } from "@/dom/dialog";
import { X } from "@/dom/lucide";
import { cn } from "@/lib/utils";

const Dialog = OpenRoot;
const DialogTrigger = OpenTrigger;
const DialogClose = OpenClose;
const DialogPortal = ({ children }) => children;
const DialogOverlay = () => null;

function DialogContent({ className, children, showCloseButton = true, style }) {
  return (
    <DialogPanel
      scrim="bg-black/40"
      style={style}
      className={cn("flex flex-col max-w-lg gap-4 rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl", className)}
      closeButton={showCloseButton ? <OpenClose aria-label="Close" className="absolute right-4 top-4 rounded-full p-2 opacity-70"><X className="h-5 w-5" /></OpenClose> : null}
    >
      {children}
    </DialogPanel>
  );
}
const DialogHeader = ({ className, ...props }) => <Div className={cn("flex flex-col gap-2 text-center", className)} {...props} />;
const DialogFooter = ({ className, ...props }) => <Div className={cn("flex flex-col-reverse gap-2", className)} {...props} />;
const DialogTitle = ({ className, ...props }) => <DialogHeading className={cn("text-lg leading-none font-semibold", className)} {...props} />;
const DialogDescription = ({ className, ...props }) => <DialogText className={cn("text-muted-foreground text-sm", className)} {...props} />;

export { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogOverlay, DialogPortal, DialogTitle, DialogTrigger };
