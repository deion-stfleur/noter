import { useEffect } from "react";
import { IconCamera, IconUpload, IconX } from "./icons";

type Props = {
  onPictures: () => void;
  onVideo: () => void;
  onClose: () => void;
};

/** Phone menu: upload screenshots or a video, or use a computer. */
export function UploadSheet({ onPictures, onVideo, onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="sheet-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <button type="button" className="sheet-x" onClick={onClose} aria-label="Close">
          <IconX size={18} />
        </button>
        <h2 id="sheet-title">Screen recording needs a computer</h2>
        <p className="sheet-lede">
          On a phone you can still make a guide. Upload screenshots or a video. Each picture
          becomes a step, and AI writes the notes.
        </p>

        <button type="button" className="sheet-opt" onClick={onPictures}>
          <span className="sheet-opt-ic">
            <IconCamera size={20} />
          </span>
          <span>
            <strong>Upload screenshots</strong>
            <small>Pick screenshots or photos. Each one becomes a step.</small>
          </span>
        </button>

        <button type="button" className="sheet-opt" onClick={onVideo}>
          <span className="sheet-opt-ic">
            <IconUpload size={20} />
          </span>
          <span>
            <strong>Upload a video</strong>
            <small>Pick a screen recording. Noter finds the steps in it.</small>
          </span>
        </button>

        <p className="sheet-note">
          <strong>Use a computer:</strong> to record your screen live, open{" "}
          <strong>{window.location.host}</strong> on a computer.
        </p>
      </div>
    </div>
  );
}
