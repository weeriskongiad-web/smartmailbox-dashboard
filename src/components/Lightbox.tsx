"use client";

import { useEffect } from "react";
import { fmtDateTime } from "@/lib/format";
import { IconClose, IconDownload, IconLeft, IconRight } from "./icons";

export type Photo = { id: string; image_url: string; timestamp: string | null };

export default function Lightbox({ photos, index, onClose, onIndex }: { photos: Photo[]; index: number; onClose: () => void; onIndex: (i: number) => void }) {
  const p = photos[index];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && index > 0) onIndex(index - 1);
      if (e.key === "ArrowRight" && index < photos.length - 1) onIndex(index + 1);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [index, photos.length, onClose, onIndex]);

  if (!p) return null;
  // Cloudinary: ขอไฟล์ต้นฉบับแบบดาวน์โหลด
  const downloadUrl = p.image_url.replace("/upload/", "/upload/fl_attachment/");

  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label="ภาพจากกล้อง" onClick={onClose}>
      <button className="btn icon lightbox-close" onClick={onClose} aria-label="ปิด"><IconClose /></button>
      {index > 0 && (
        <button className="btn icon lightbox-nav prev" onClick={(e) => { e.stopPropagation(); onIndex(index - 1); }} aria-label="ภาพก่อนหน้า"><IconLeft /></button>
      )}
      {index < photos.length - 1 && (
        <button className="btn icon lightbox-nav next" onClick={(e) => { e.stopPropagation(); onIndex(index + 1); }} aria-label="ภาพถัดไป"><IconRight /></button>
      )}
      <img src={p.image_url} alt={`ภาพเมื่อ ${fmtDateTime(p.timestamp)}`} onClick={(e) => e.stopPropagation()} />
      <div className="lightbox-bar" onClick={(e) => e.stopPropagation()}>
        <span>{fmtDateTime(p.timestamp)}</span>
        <span className="muted">· {index + 1} / {photos.length}</span>
        <a className="btn" href={downloadUrl}><IconDownload /> ดาวน์โหลด</a>
      </div>
    </div>
  );
}
