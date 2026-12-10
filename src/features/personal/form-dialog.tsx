import { useRef, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export function PersonalFormDialog({
  open,
  onOpenChange,
  title,
  description,
  disabled,
  error,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  disabled: boolean;
  error?: string | undefined;
  children: ReactNode;
}) {
  const opener = useRef<HTMLElement | null>(null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="personal-form-dialog"
        onOpenAutoFocus={() => {
          opener.current =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (opener.current?.isConnected) opener.current.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {description ?? "Salva per confermare. Puoi chiudere il modulo senza salvare."}
          </DialogDescription>
        </DialogHeader>
        <fieldset className="personal-dialog-body" disabled={disabled}>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          {children}
        </fieldset>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Chiudi senza salvare
        </Button>
      </DialogContent>
    </Dialog>
  );
}
