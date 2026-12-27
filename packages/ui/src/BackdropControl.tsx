// The camera picture's background: as it is, blurred, or one colour (cameraBackdrop.ts). One line of fixed size; the colour's and the strength's places are kept while they are not used.
import { useSyncExternalStore } from "react";
import { BACKDROP_DEFAULT, BLUR_MAX, BLUR_MIN, cameraBackdrop, setCameraBackdrop, subscribeCameraBackdrop, type BackdropMode } from "./cameraBackdrop";
import { ChoiceButton } from "./Controls";
import { SliderNumber } from "./SliderNumber";
import { tr, useLang } from "./i18n";

/** The choice and, for a plain colour, its colour. */
export function BackdropChoice({ testId = "cam-backdrop" }: { testId?: string }) {
  useLang(); const b = useSyncExternalStore(subscribeCameraBackdrop, cameraBackdrop, cameraBackdrop), plain = b.mode === "colour";
  return <span style={{ display: "inline-flex", gap: "var(--nb-space-1)", alignItems: "center", minWidth: 0 }}>
    <ChoiceButton<BackdropMode> value={b.mode} options={[{ value: "none", label: tr("そのまま", "As it is") }, { value: "blur", label: tr("ぼかす", "Blurred") }, { value: "colour", label: tr("ベタ色", "Plain colour") }]} onChange={(mode) => setCameraBackdrop({ mode })} width="8em" testId={testId} title={tr("映像の、人以外の所", "Everything in the picture but the person")} />
    <input type="color" value={b.colour} disabled={!plain} onChange={(e) => setCameraBackdrop({ colour: e.currentTarget.value })} data-testid={`${testId}-colour`} title={tr("背景の色を選ぶ", "Pick the background colour")} aria-label={tr("背景の色を選ぶ", "Pick the background colour")}
      style={{ width: "calc(var(--nb-ctl-h) * 1.6)", height: "var(--nb-ctl-h)", boxSizing: "border-box", padding: 0, flex: "0 0 auto", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)", background: "transparent", cursor: plain ? "pointer" : "default", visibility: plain ? "visible" : "hidden" }} />
  </span>;
}
/** How strong the blur is. */
export function BackdropBlur({ testId = "cam-backdrop-blur" }: { testId?: string }) {
  useLang(); const b = useSyncExternalStore(subscribeCameraBackdrop, cameraBackdrop, cameraBackdrop);
  return <SliderNumber value={b.blur} min={BLUR_MIN} max={BLUR_MAX} step={1} defaultValue={BACKDROP_DEFAULT.blur} onCommit={(blur) => setCameraBackdrop({ blur })} name={tr("ぼかしの強さ", "Blur strength")} testId={testId} boxWidth={6} />;
}
