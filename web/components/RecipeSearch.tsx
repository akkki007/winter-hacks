"use client";

import { Fragment, useEffect, useId, useRef, useState } from "react";

import { isEmpty, splitMarks, type Query } from "../lib/search";
import { Icon, type IconName } from "./Icon";

export type Hit = {
  /** The id of the element on the page to jump to. */
  id: string;
  group: "Ingredient" | "Step" | "Tip";
  label: string;
  snippet: string;
  lang?: "hi";
};

const GROUP_ICON: Record<Hit["group"], IconName> = {
  Ingredient: "leaf",
  Step: "list",
  Tip: "bookmark",
};

/** Text with the parts that match the search marked. */
export function Marked({ text, query }: { text: string | null | undefined; query: Query }) {
  if (!text) return null;
  if (isEmpty(query)) return <>{text}</>;
  return (
    <>
      {splitMarks(text, query).map((piece, index) =>
        piece.hit ? <mark key={index}>{piece.text}</mark> : <Fragment key={index}>{piece.text}</Fragment>,
      )}
    </>
  );
}

type Props = {
  value: string;
  query: Query;
  hits: Hit[];
  onChange: (value: string) => void;
  onJump: (id: string) => void;
};

export function RecipeSearch({ value, query, hits, onChange, onJump }: Props) {
  const input = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();

  const showList = open && value.trim().length > 0;
  const current = hits.length ? Math.min(active, hits.length - 1) : -1;

  // "/" or Ctrl+K reaches the search from anywhere on the page.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      const slash = event.key === "/" && !typing;
      const palette = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k";
      if (slash || palette) {
        event.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!showList || current < 0) return;
    document.getElementById(`${listId}-${current}`)?.scrollIntoView({ block: "nearest" });
  }, [current, listId, showList]);

  const go = (index: number) => {
    const hit = hits[index];
    if (!hit) return;
    setOpen(false);
    onJump(hit.id);
  };

  return (
    <div
      className="search"
      data-open={showList ? "yes" : "no"}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <Icon name="search" size={17} className="search-icon" />
      <input
        ref={input}
        type="search"
        role="combobox"
        aria-label="Search this recipe"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && current >= 0 ? `${listId}-${current}` : undefined}
        placeholder="Search ingredients, steps or her words"
        autoComplete="off"
        spellCheck={false}
        value={value}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          onChange(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && hits.length) {
            event.preventDefault();
            setOpen(true);
            setActive((current + 1) % hits.length);
          } else if (event.key === "ArrowUp" && hits.length) {
            event.preventDefault();
            setOpen(true);
            setActive((current - 1 + hits.length) % hits.length);
          } else if (event.key === "Enter" && current >= 0) {
            event.preventDefault();
            go(current);
          } else if (event.key === "Escape") {
            event.preventDefault();
            if (value) onChange("");
            else input.current?.blur();
            setOpen(false);
          }
        }}
      />
      {value ? (
        <button
          type="button"
          className="search-clear"
          aria-label="Clear search"
          onClick={() => {
            onChange("");
            input.current?.focus();
          }}
        >
          <Icon name="x" size={15} />
        </button>
      ) : (
        <kbd className="search-kbd" aria-hidden="true">
          /
        </kbd>
      )}

      {showList ? (
        <div className="search-pop">
          {hits.length ? (
            <ul role="listbox" id={listId} aria-label="Matches in this recipe">
              {hits.map((hit, index) => (
                <li
                  key={hit.id}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === current}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => go(index)}
                >
                  <span className="search-kind" aria-hidden="true">
                    <Icon name={GROUP_ICON[hit.group]} size={15} />
                  </span>
                  <span className="search-text">
                    <span className="search-label">
                      <span className="sr-only">{hit.group}: </span>
                      {hit.label}
                    </span>
                    <span className="search-snippet" lang={hit.lang}>
                      <Marked text={hit.snippet} query={query} />
                    </span>
                  </span>
                  <Icon name="enter" size={14} className="search-go" />
                </li>
              ))}
            </ul>
          ) : (
            <p className="search-empty" id={listId}>
              Nothing matches “{value.trim()}”. Try an ingredient, a time like 0:27, or a Hindi
              word like <i>paani</i>.
            </p>
          )}
          <p className="search-foot" aria-hidden="true">
            <span>
              <kbd>↑</kbd>
              <kbd>↓</kbd> move
            </span>
            <span>
              <kbd>Enter</kbd> jump
            </span>
            <span>
              <kbd>Esc</kbd> clear
            </span>
            <span className="search-count">
              {hits.length} {hits.length === 1 ? "match" : "matches"}
            </span>
          </p>
        </div>
      ) : null}

      <span className="sr-only" role="status" aria-live="polite">
        {value.trim() ? `${hits.length} ${hits.length === 1 ? "match" : "matches"}` : ""}
      </span>
    </div>
  );
}
