"use client";

import { useId, useState, type FormEvent, type KeyboardEvent } from "react";

interface Props {
  onSearch: (q: string) => Promise<string | null>;
  disabled: boolean;
  /** county names matching what has been typed */
  suggest: (q: string) => string[];
}

const MAX_SUGGESTIONS = 6;

/**
 * Search by postcode, district or county. Postcodes are looked up on the
 * device from the bundled postcode files; counties come from the district data.
 */
export default function SearchBox({ onSearch, disabled, suggest }: Props) {
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const options = open ? suggest(q).slice(0, MAX_SUGGESTIONS) : [];

  async function run(query: string) {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    setOpen(false);
    setActive(-1);
    try {
      const err = await onSearch(query);
      setMsg(err);
      if (err && /Pick one/.test(err)) setOpen(true);
      if (!err) (document.activeElement as HTMLElement | null)?.blur(); // drop the phone keyboard
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    run(active >= 0 && options[active] ? options[active] : q);
  }

  function pick(name: string) {
    setQ(name);
    run(name);
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (!options.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => (a + 1) % options.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (a <= 0 ? options.length - 1 : a - 1));
    } else if (e.key === "Escape") {
      setOpen(false);
      setActive(-1);
    }
  }

  return (
    <form className="search" role="search" onSubmit={submit}>
      <input
        type="search"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setActive(-1);
          setMsg(null);
        }}
        onKeyDown={onKey}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Postcode or county, e.g. M14 5AB"
        aria-label="Search for a postcode, district or county"
        role="combobox"
        aria-expanded={options.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        autoCapitalize="words"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        maxLength={40}
      />
      <button type="submit" disabled={disabled || busy}>
        {busy ? "…" : "Go"}
      </button>
      {options.length > 0 && (
        <ul className="suggest" id={listId} role="listbox" aria-label="Counties">
          {options.map((name, i) => (
            <li key={name} id={`${listId}-${i}`} role="option" aria-selected={i === active}>
              <button
                type="button"
                className={i === active ? "on" : undefined}
                // Keep focus in the input so the list isn't closed before the tap lands.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(name)}
              >
                {name}
                <span>county</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {msg && (
        <p className="search-msg" role="status">
          {msg}
        </p>
      )}
    </form>
  );
}
