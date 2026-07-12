/**
 * Zeigt das Team-Emblem: beginnt der Wert mit "/" ist es ein lokaler
 * Logo-Pfad (public/logos/…) und wird als <img> gerendert, sonst als
 * Text (Emoji-Fallback, z. B. 🏳️). Ersetzt die reinen Flaggen-Spans
 * aus dem WM-Spiel, ohne das flag-Feld im Schema zu ändern.
 */
export function TeamBadge({
  value,
  size = 24,
}: {
  value: string | null | undefined;
  size?: number;
}) {
  if (value && value.startsWith("/")) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={value}
        alt=""
        width={size}
        height={size}
        style={{ objectFit: "contain", display: "inline-block", verticalAlign: "middle" }}
      />
    );
  }
  return (
    <span className="flag" style={{ fontSize: size }}>
      {value ?? "🏳️"}
    </span>
  );
}
