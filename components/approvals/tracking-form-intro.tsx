import type { TrackingFormMeta } from "@/lib/approvals/constants";

/** İşe Giriş / İşten Çıkış takip formunun başındaki Genel Koordinatör talimatı (kâğıt formla aynı metin). */
export function TrackingFormIntro({ meta }: { meta: TrackingFormMeta }) {
  return (
    <div className="rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground space-y-0.5">
      {meta.intro.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <p className="text-right font-medium">{meta.introSignedBy}</p>
    </div>
  );
}
