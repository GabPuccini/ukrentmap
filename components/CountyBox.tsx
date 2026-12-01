"use client";

import { colourFor, textOn } from "@/lib/colors";
import { summarise, type County } from "@/lib/counties";
import { pounds } from "@/lib/format";
import { BED_LABEL, type Beds, type DistrictData, type Meta } from "@/lib/types";

interface Props {
  county: County;
  data: DistrictData;
  meta: Meta;
  beds: Beds;
  cvd: boolean;
  onDetails: () => void;
  onClose: () => void;
}

/**
 * The strip under the search bar after picking a county: its typical rent and
 * cheapest and dearest areas, small enough that the county itself stays in
 * view on a phone. Details opens the full card.
 */
export default function CountyBox({ county, data, meta, beds, cvd, onDetails, onClose }: Props) {
  const s = summarise(county, data, beds);
  const ranked = s.areas.filter((a) => a.v != null);
  const bg = colourFor(s.median, meta.scale[beds], cvd);
  const cheap = ranked[0];
  const dear = ranked[ranked.length - 1];
  return (
    <section className="county-box" aria-label={`${county.label} county`}>
      <span className="county-box-price" style={{ background: bg, color: textOn(bg) }}>
        {s.median == null ? "No data" : pounds(s.median)}
      </span>
      <div className="county-box-text">
        <strong>{county.label}</strong>
        <small>
          {s.median == null ? "no published rents" : `typical ${BED_LABEL[beds]}`} · {county.districts.length} districts
        </small>
        {ranked.length > 1 && (
          <small>
            Cheapest {cheap.name} {pounds(cheap.v)} · Most expensive {dear.name} {pounds(dear.v)}
          </small>
        )}
      </div>
      <div className="county-box-actions">
        <button className="county-box-close" onClick={onClose} aria-label="Clear county">
          ×
        </button>
        <button className="link" onClick={onDetails}>
          Details
        </button>
      </div>
    </section>
  );
}
