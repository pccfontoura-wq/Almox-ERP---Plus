const NAME_CONNECTORS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);

/**
 * Extracts up to two uppercase initials from a user's full name.
 * Example: "Paulo Fontoura" -> "PF", "Maria da Silva" -> "MS", "Administrador Master" -> "AM"
 */
export function getUserInitials(name?: string | null): string {
  const cleaned = (name || '').trim();
  if (!cleaned) return 'U';

  const rawParts = cleaned.split(/\s+/).filter(Boolean);
  if (rawParts.length === 1) {
    return rawParts[0].charAt(0).toUpperCase();
  }

  const significantParts = rawParts.filter((part, idx) => {
    if (idx === 0 || idx === rawParts.length - 1) return true;
    return !NAME_CONNECTORS.has(part.toLowerCase());
  });

  const parts = significantParts.length >= 2 ? significantParts : rawParts;
  const firstInitial = parts[0].charAt(0).toUpperCase();
  const lastInitial = parts[parts.length - 1].charAt(0).toUpperCase();

  return `${firstInitial}${lastInitial}`;
}
