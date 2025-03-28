import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface GameChronicleDialogProps {
  isOpen: boolean;
  onClose: () => void;
  chronicle: string;
}

export function GameChronicleDialog({ isOpen, onClose, chronicle }: GameChronicleDialogProps) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[800px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Crónica del Partido</DialogTitle>
        </DialogHeader>
        <div className="mt-4 prose prose-slate max-w-none">
          {chronicle.split('\n').map((paragraph, index) => (
            <p key={index} className="mb-4">{paragraph}</p>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
