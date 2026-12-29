"use client";

import { useMemo, useState, useEffect, useRef, useCallback, useLayoutEffect } from "react";
import { Icon } from "@/components/Icon";
import { type InventoryProduct } from "@/lib/inventory/types";
import { portalText, type Locale } from "@/lib/portal-i18n";

type FeaturedProductsSelectorProps = {
  products: InventoryProduct[];
  selectedSkus: (string | null)[];
  onSkuChange: (position: number, sku: string | null) => void;
  locale: Locale;
};

const NUM_POSITIONS = 5;
const DEFAULT_SKUS = ["01A", "01B", "01C"]; // Mandatory default SKUs

// --- Searchable combobox state ---
type ComboboxState = {
  open: boolean;
  searchTerm: string;
  highlightedIndex: number;
};

type ComboboxOptions = {
  sku: string;
  name: string;
  disabled: boolean;
};

export function FeaturedProductsSelector({
  products,
  selectedSkus,
  onSkuChange,
  locale,
}: FeaturedProductsSelectorProps) {
  const t = portalText[locale];

  // --- Memoize eligible products: published, not archived ---
  const eligibleProducts = useMemo(() => {
    return products.filter(
      (p) => p.publicationStatus === "published" && p.archived === false,
    );
  }, [products]);

  // --- Build option data per position (mutual exclusion with disabled) ---
  const optionData = useMemo(() => {
    const result: { options: ComboboxOptions[]; currentSku: string | null }[] = [];
    for (let i = 0; i < NUM_POSITIONS; i++) {
      const otherSelected = selectedSkus
        .filter((_, j) => j !== i)
        .filter((sku): sku is string => sku !== null);
      const available = eligibleProducts.map((p) => ({
        sku: p.sku,
        name: p.name,
      }));
      const options = available.map((item) => {
        const isOtherSelected = otherSelected.includes(item.sku);
        const isOwnSelection = selectedSkus[i] === item.sku;
        return {
          sku: item.sku,
          name: item.name,
          disabled: isOtherSelected && !isOwnSelection,
        };
      });
      result.push({ options, currentSku: selectedSkus[i] });
    }
    return result;
  }, [eligibleProducts, selectedSkus]);

  // --- Open combobox state (only one open at a time) ---
  const [comboboxOpen, setComboboxOpen] = useState<{ position: number } | null>(
    null,
  );
  const [comboboxSearch, setComboboxSearch] = useState("");

  // --- Ref map to track the active slot element for positioning ---
  // Uses position as key so each slot has its own ref
  const slotRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  // --- Ref to track the panel element for positioning ---
  const panelRef = useRef<HTMLDivElement>(null);

  // Attach refs to DOM nodes
  // slotRefs.current.get(position) gives the element for that slot
  // panelRef will be wired to the .combobox-panel div that is currently open
  
  // --- Highlighted index per open position ---
  const highlightedRefs = useRef<Map<number, number>>(new Map());

  // Do not apply default selections inside the selector; parent handles this.

  // --- Close all open comboboxes ---
  const closeAllComboboxes = () => {
    setComboboxOpen(null);
    setComboboxSearch("");
  };

  // --- Tooltip toggle state ---
  const [tooltipOpen, setTooltipOpen] = useState(false);
  const starRef = useRef<HTMLSpanElement>(null);

  const toggleTooltip = () => setTooltipOpen((prev) => !prev);

  const closeTooltip = () => setTooltipOpen(false);

  // --- Close tooltip when clicking anywhere outside the star ---
  useEffect(() => {
    if (!tooltipOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (starRef.current && starRef.current.contains(target)) return;
      closeTooltip();
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [tooltipOpen]);

  // --- Position the dropdown panel relative to its slot ---
  const positionPanel = useCallback(() => {
    if (!comboboxOpen || !panelRef.current) return;

    const slotElement = slotRefs.current.get(comboboxOpen.position);
    if (!slotElement) return;

    const slotRect = slotElement.getBoundingClientRect();
    const panel = panelRef.current;
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;

    // Panel width is approximately twice the slot width, clamped to the viewport
    const panelWidth = Math.min(slotRect.width * 2, viewportWidth - 16);

    // Measure the panel height (after it has been rendered)
    const panelHeight = panel.offsetHeight || 200;

    // Calculate available space below and above the slot
    const spaceBelow = viewportHeight - slotRect.bottom;
    const spaceAbove = slotRect.top;

    // Prefer opening below if the panel fits (with 8px margin from viewport edge)
    const fitsBelow = spaceBelow >= panelHeight + 8;
    // Prefer opening above if the panel fits (with 8px margin from viewport edge)
    const fitsAbove = spaceAbove >= panelHeight + 8;

    let top: number;
    if (fitsBelow) {
      // Open below the slot (default)
      top = slotRect.bottom + 4; // 4px gap below the slot
    } else if (fitsAbove) {
      // Not enough room below, but fits above: open above the slot
      top = slotRect.top - panelHeight - 4;
    } else {
      // Neither fits perfectly: open below and clamp to viewport
      top = slotRect.bottom + 4;
      if (top + panelHeight > viewportHeight - 8) {
        top = viewportHeight - panelHeight - 8;
      }
    }
    // Clamp within the viewport (safety net)
    top = Math.max(8, Math.min(top, viewportHeight - panelHeight - 8));

    // Align the panel with the slot, clamped to the viewport
    let left = slotRect.left;
    if (left + panelWidth > viewportWidth - 8) {
      left = viewportWidth - panelWidth - 8;
    }
    left = Math.max(8, left);

    // Apply fixed positioning so the panel is an overlay
    panel.style.position = "fixed";
    panel.style.top = `${top}px`;
    panel.style.left = `${left}px`;
    panel.style.width = `${panelWidth}px`;
    panel.style.maxHeight = `${Math.min(panelHeight, viewportHeight * 0.6)}px`;
    panel.style.zIndex = "1000";
  }, [comboboxOpen]);

  // --- Reposition the open panel on scroll/resize ---
  useEffect(() => {
    if (!comboboxOpen) return;

    const handleReposition = () => positionPanel();
    window.addEventListener("scroll", handleReposition, { passive: true });
    window.addEventListener("resize", handleReposition);

    return () => {
      window.removeEventListener("scroll", handleReposition);
      window.removeEventListener("resize", handleReposition);
    };
  }, [comboboxOpen, positionPanel]);

  // --- Outside-click handling: close the open dropdown when clicking outside the slot and panel ---
  useEffect(() => {
    if (!comboboxOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      const slotElement = slotRefs.current.get(comboboxOpen.position);
      const panelElement = panelRef.current;
      if (slotElement && slotElement.contains(target)) return;
      if (panelElement && panelElement.contains(target)) return;
      closeAllComboboxes();
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [comboboxOpen]);

  // --- Position the panel whenever it is open (covers search-driven height changes) ---
  useLayoutEffect(() => {
    if (!comboboxOpen) return;
    positionPanel();
  }, [comboboxOpen, positionPanel]);

  // --- Render a single slot ---
  const renderSlot = (position: number) => {
    const { options, currentSku } = optionData[position];
    const isMandatory = position < 3;
    const currentDisplaySku = currentSku ?? (isMandatory ? "" : "N/A");
    const currentSearch = comboboxOpen?.position === position ? comboboxSearch : "";

    // Highlighted index for this position
    const initialHighlight =
      highlightedRefs.current.get(position) ?? -1;

    // Sort state for this position (ascending by default)
    const [sortAscending, setSortAscending] = useState(true);

    // Filter options based on search term
    const filteredOptions = useMemo(() => {
      const sorted = [...options].sort((a, b) => {
        const comparison = a.sku.localeCompare(b.sku);
        return sortAscending ? comparison : -comparison;
      });
      if (!currentSearch) {
        return sorted;
      }
      const term = currentSearch.toLowerCase();
      return sorted.filter(
        (opt) =>
          opt.sku.toLowerCase().includes(term) ||
          opt.name.toLowerCase().includes(term),
      );
    }, [currentSearch, options, sortAscending]);

    // Determine if clear option should appear (optional slots only)
    const showClear = isMandatory ? false : currentSku !== null;

    // ARIA labels
    const ariaLabel = isMandatory
      ? `Featured product slot ${position + 1} (mandatory)`
      : `Featured product slot ${position + 1} (optional)`;

    return (
      <div
        key={position}
        ref={(el) => {
          if (el) {
            slotRefs.current.set(position, el);
          } else {
            slotRefs.current.delete(position);
          }
        }}
        className={`featured-products-slot ${isMandatory ? "mandatory" : "optional"} ${currentSku !== null ? "selected" : ""}`}
        role="button"
        tabIndex={0}
        onClick={() => {
          // If same combobox is open, close it; otherwise open this one
          if (comboboxOpen?.position === position) {
            closeAllComboboxes();
          } else {
            setComboboxOpen({ position });
            // Reset highlight when opening
            highlightedRefs.current.set(position, 0);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (comboboxOpen?.position === position) {
              // Select highlighted option or close
              const highlightedIdx = highlightedRefs.current.get(position) ?? -1;
              if (highlightedIdx >= 0 && highlightedIdx < filteredOptions.length) {
                const selected = filteredOptions[highlightedIdx];
                if (!selected.disabled || selected.sku === currentSku) {
                  onSkuChange(position, selected.sku);
                }
                closeAllComboboxes();
              } else {
                closeAllComboboxes();
              }
            } else {
              setComboboxOpen({ position });
              highlightedRefs.current.set(position, 0);
            }
          } else if (e.key === "Escape") {
            closeAllComboboxes();
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            const idx = highlightedRefs.current.get(position) ?? -1;
            const next = idx + 1;
            const max = filteredOptions.length - 1;
            highlightedRefs.current.set(position, Math.min(next, max));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            const idx = highlightedRefs.current.get(position) ?? -1;
            const prev = idx - 1;
            highlightedRefs.current.set(position, Math.max(prev, 0));
          } else if (e.key === "Home") {
            e.preventDefault();
            highlightedRefs.current.set(position, 0);
          } else if (e.key === "End") {
            e.preventDefault();
            highlightedRefs.current.set(position, filteredOptions.length - 1);
          }
        }}
      >
        {/* Section A: Sequence number */}
        <span className="slot-number">
          {position + 1}{isMandatory && <span className="slot-asterisk">*</span>}
        </span>
        {/* Section B: Selected SKU */}
        <span className="slot-sku">{currentDisplaySku}</span>
        {/* Section C: Dropdown trigger */}
        <div className="slot-dropdown" onClick={() => {
          if (comboboxOpen?.position === position) {
            closeAllComboboxes();
          } else {
            setComboboxOpen({ position });
            highlightedRefs.current.set(position, 0);
          }
        }}>
          <span
            className={`slot-chevron ${comboboxOpen?.position === position ? "open" : ""}`}
            aria-hidden="true"
          >
            &nbsp;&#9660;
          </span>
          <select
            className="slot-select-hidden"
            value={currentSku ?? ""}
            onChange={(e) => onSkuChange(position, e.target.value as string | null)}
            style={{ display: "none" }}
            aria-hidden="true"
          >
            {options.map((opt) => (
              <option
                key={opt.sku}
                value={opt.sku}
                disabled={opt.disabled}
              >
                {opt.sku}
              </option>
            ))}
          </select>
        </div>
        {/* Searchable dropdown panel (only when open for this position) */}
        {comboboxOpen?.position === position && (
          <div
            ref={panelRef}
            className="combobox-panel"
            role="listbox"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Escape") {
                closeAllComboboxes();
              } else if (e.key === "Enter") {
                e.preventDefault();
                const idx = highlightedRefs.current.get(position) ?? -1;
                if (idx >= 0 && idx < filteredOptions.length) {
                  const selected = filteredOptions[idx];
                  onSkuChange(position, selected.sku);
                  closeAllComboboxes();
                } else {
                  closeAllComboboxes();
                }
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                const idx = highlightedRefs.current.get(position) ?? -1;
                const next = idx + 1;
                highlightedRefs.current.set(position, Math.min(next, filteredOptions.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                const idx = highlightedRefs.current.get(position) ?? -1;
                const prev = idx - 1;
                highlightedRefs.current.set(position, Math.max(prev, 0));
              } else if (e.key === "Home") {
                e.preventDefault();
                highlightedRefs.current.set(position, 0);
              } else if (e.key === "End") {
                e.preventDefault();
                highlightedRefs.current.set(position, filteredOptions.length - 1);
              }
            }}
          >
            {/* Search input at top */}
            <div className="combobox-search">
              <input
                type="text"
                placeholder={locale === "hi" ? "SKU टाइप करें..." : "Type SKU..."}
                value={comboboxSearch}
                onChange={(e) => setComboboxSearch(e.target.value)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Escape") {
                    closeAllComboboxes();
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    const idx = highlightedRefs.current.get(position) ?? -1;
                    if (idx >= 0 && idx < filteredOptions.length) {
                      const selected = filteredOptions[idx];
                      onSkuChange(position, selected.sku);
                      closeAllComboboxes();
                    } else {
                      closeAllComboboxes();
                    }
                  }
                }}
                autoFocus
              />
              <button
                type="button"
                className="sort-toggle"
                onClick={() => {
                  setSortAscending(!sortAscending);
                }}
                aria-label={sortAscending ? "Sort ascending" : "Sort descending"}
                aria-live="polite"
              >
                {sortAscending ? '↑' : '↓'}
              </button>
            </div>
            {/* Options list */}
            <div className="combobox-options">
              {filteredOptions.map((opt, idx) => {
                const isHighlighted =
                  highlightedRefs.current.get(position) === idx;
                const isCurrentSlotSelection = opt.sku === currentSku;
                const isOtherSlotDisabled = opt.disabled && !isCurrentSlotSelection;

                return (
                  <div
                    key={opt.sku}
                    role="option"
                    className={`combobox-option ${isHighlighted ? "highlighted" : ""} ${isOtherSlotDisabled ? "disabled" : ""}`}
                    onClick={() => {
                      if (opt.disabled && !isCurrentSlotSelection) return;
                      onSkuChange(position, opt.sku);
                      closeAllComboboxes();
                    }}
                    onMouseOver={() => {
                      highlightedRefs.current.set(position, idx);
                    }}
                    tabIndex={0}
                    aria-selected={isCurrentSlotSelection || !isOtherSlotDisabled ? "true" : "false"}
                    aria-disabled={isOtherSlotDisabled}
                    style={{
                      color: isOtherSlotDisabled
                        ? "#8a9589"
                        : isCurrentSlotSelection
                        ? "#1e4d2b"
                        : "#29372b",
                    }}
                  >
                    <span className="combobox-sku">{opt.sku}</span>
                    <span className="combobox-name">{opt.name}</span>
                    {isCurrentSlotSelection && (
                      <span className="combobox-tick">✓</span>
                    )}
                  </div>
                );
              })}
              {/* Clear option for optional slots */}
              {showClear && (
                <div
                  key="clear"
                  role="option"
                  className="combobox-option combobox-clear"
                  onClick={() => {
                    onSkuChange(position, null);
                    closeAllComboboxes();
                  }}
                  onMouseOver={() => {
                    highlightedRefs.current.set(position, filteredOptions.length);
                  }}
                  tabIndex={0}
                >
                  {locale === "hi" ? "चयन हटाएँ" : "Clear selection"}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="featured-products-selector">
      <span
        className="featured-products-star"
        ref={starRef}
        onClick={toggleTooltip}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggleTooltip();
          }
        }}
        tabIndex={0}
        role="button"
        aria-label={locale === "hi" ? t.tooltipFeaturedProductsHi : t.tooltipFeaturedProducts}
      >
        <Icon name="star" size={25} />
        {tooltipOpen && (
          <span className="featured-products-tooltip">
            {locale === "hi" ? t.tooltipFeaturedProductsHi : t.tooltipFeaturedProducts}
          </span>
        )}
      </span>
      {[...Array(NUM_POSITIONS).keys()].map(renderSlot)}
    </div>
  );
}
