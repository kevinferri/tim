import { DialogFooter } from "@/components/ui/dialog";

// Stays at the bottom right of a settings tab while the tab's content scrolls behind it.
export function CircleDialogFooter({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <DialogFooter className="sticky bottom-0 mt-auto flex-row justify-end space-x-2 bg-background pb-1 pt-4">
      {children}
    </DialogFooter>
  );
}
