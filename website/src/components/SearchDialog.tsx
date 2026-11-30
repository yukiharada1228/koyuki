import { Fragment, useEffect, useRef, type RefObject, type Dispatch, type SetStateAction } from "react";
import { Icon } from "../icons";
type SearchPage = {
  path: string;
  section: string;
  category: string;
  title: string;
  text: string;
};
type Props = {
  dialog: RefObject<HTMLDialogElement | null>;
  query: string;
  setQuery: (value: string) => void;
  found: readonly SearchPage[];
  selectedIndex: number;
  setSelectedIndex: Dispatch<SetStateAction<number>>;
  navigate: (href: string) => void;
  favoritePaths: readonly string[];
  toggleFavorite: (path: string) => void;
  removeRecent: (path: string) => void;
};
function Highlight({ text, term, normalized }: { text: string; term: string; normalized: string }) {
  const at = term ? text.toLowerCase().indexOf(normalized) : -1;
  return at < 0 ? (
    <>{text}</>
  ) : (
    <>
      {text.slice(0, at)}
      <mark>{text.slice(at, at + term.length)}</mark>
      {text.slice(at + term.length)}
    </>
  );
}
function excerpt(text: string, normalized: string) {
  const at = text.toLowerCase().indexOf(normalized);
  const start = Math.max(0, at - 35);
  return (start ? "…" : "") + text.slice(start, start + 120);
}
function SearchArtwork({ name }: { name: 'document' | 'heading' | 'history' | 'return' | 'favorite' | 'favorite-filled' }) {
  return <svg width="20" height="20" viewBox="0 0 20 20" strokeWidth="1.4" aria-hidden="true">
    <use href={'/icons/search.svg#' + name} width="20" height="20" />
  </svg>;
}
export function SearchDialog({
  dialog,
  query,
  setQuery,
  found,
  selectedIndex,
  setSelectedIndex,
  navigate,
  favoritePaths,
  toggleFavorite,
  removeRecent,
}: Props) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (dialog.current?.open)
      document.getElementById(`search-result-${selectedIndex}`)?.scrollIntoView({block: "nearest"});
  }, [selectedIndex, found, dialog]);
  const term = query.trim(), normalized = term.toLowerCase();
  const searching = term.length > 0;
  return (
    <dialog
      ref={dialog}
      aria-labelledby="search-title"
      onClick={(event) => {
        if (event.target === dialog.current) dialog.current.close();
      }}
    >
      <div className="search-box">
        <h2 id="search-title" className="sr-only">
          ドキュメントを検索
        </h2>
        <div className="search-bar">
          <div className="search-form">
            <Icon name="search" size={15} />
            <input
              ref={input}
              autoFocus
              type="search"
              maxLength={64}
              autoComplete="off"
              spellCheck={false}
              enterKeyHint={found.length ? "go" : "search"}
              aria-autocomplete="list"
              role="combobox"
              aria-haspopup="grid"
              aria-expanded={true}
              aria-controls="search-results"
              aria-activedescendant={
                found[selectedIndex]
                  ? `search-result-${selectedIndex}`
                  : undefined
              }
              aria-label="検索語"
              placeholder="ドキュメントを検索"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setSelectedIndex(0);
              }}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return;
                if (
                  ["ArrowDown", "ArrowUp"].includes(event.key) &&
                  found.length
                ) {
                  event.preventDefault();
                  setSelectedIndex(
                    (index) =>
                      (index +
                        (event.key === "ArrowDown" ? 1 : -1) +
                        found.length) %
                      found.length,
                  );
                }
                if (event.key === "Enter" && found[selectedIndex]) {
                  event.preventDefault();
                  navigate(found[selectedIndex].path);
                }
              }}
            />
            {query && (
              <button
                className="search-reset"
                aria-label="検索語を消去"
                onClick={() => {
                  setQuery("");
                  setSelectedIndex(0);
                  input.current?.focus();
                }}
              >
                <Icon name="close" size={20} />
              </button>
            )}
          </div>
          <button
            className="search-cancel"
            aria-label="検索を閉じる"
            onClick={() => dialog.current?.close()}
          >
            Cancel
          </button>
        </div>
        <div
          className="search-results"
          id="search-results"
          role="grid"
          aria-label="検索結果"
        >
          {found.length ? (
            found.map((p, index) => {
              const favorite = favoritePaths.includes(p.path);
              const fragment = p.path.includes('#');
              const titleMatches = p.title.toLowerCase().includes(normalized);
              const title = searching && !titleMatches ? excerpt(p.text, normalized) : p.title;
              const context = titleMatches ? p.section : p.title;
              const groupStarts = index === 0 || (searching
                ? p.category !== found[index - 1].category
                : favorite !== favoritePaths.includes(found[index - 1].path));
              return (
                <Fragment key={p.path}>
                  {groupStarts && (
                    <div role="row" className="search-history-label">
                      <div role="columnheader">{searching ? (p.category === 'Home' ? 'Koyuki' : p.category) : favorite ? 'お気に入り' : '最近の検索'}</div>
                    </div>
                  )}
                  <div
                    className={'search-hit' + (!searching ? ' search-hit-history' : fragment ? ' search-hit-fragment' : '')}
                    id={`search-result-${index}`}
                    role="row"
                    aria-selected={index === selectedIndex}
                    onMouseMove={() => setSelectedIndex(index)}
                    onFocus={() => setSelectedIndex(index)}
                  >
                    <div role="gridcell" className="search-hit-link">
                      <a className="search-result" href={p.path}>
                        <span className="search-hit-icon"><SearchArtwork name={!searching ? 'history' : fragment ? 'heading' : 'document'} /></span>
                        <span className="search-result-text">
                          <strong><Highlight text={title} term={term} normalized={normalized} /></strong>
                          {searching && (fragment || !titleMatches) && <small className="search-context">{context}</small>}
                        </span>
                        {searching && <span className="search-enter"><SearchArtwork name="return" /></span>}
                      </a>
                    </div>
                    {!searching && (
                      <div role="gridcell" className="search-hit-actions">
                        <button
                          type="button"
                          aria-label={(favorite ? 'お気に入りから削除：' : 'お気に入りに保存：') + p.title}
                          aria-pressed={favorite}
                          onClick={() => {
                            toggleFavorite(p.path);
                            setSelectedIndex(0);
                            input.current?.focus();
                          }}
                        ><SearchArtwork name={favorite ? 'favorite-filled' : 'favorite'} /></button>
                        {!favorite && (
                          <button
                            type="button"
                            aria-label={'履歴から削除：' + p.title}
                            onClick={() => {
                              removeRecent(p.path);
                              setSelectedIndex(0);
                              input.current?.focus();
                            }}
                          ><Icon name="close" size={20} /></button>
                        )}
                      </div>
                    )}
                  </div>
                </Fragment>
              );
            })
          ) : (
            <p role="status" className="search-empty">
              {searching
                ? "一致するページがありません"
                : "最近の検索はありません"}
            </p>
          )}
        </div>
        <div className="search-footer">
          <span className="search-brand">Search Koyuki</span>
          <div className="search-commands" role="group" aria-label="キーボード操作">
            <span><kbd>↵</kbd> 選択</span>
            <span><kbd>↓</kbd><kbd>↑</kbd> 移動</span>
            <span><kbd>esc</kbd> 閉じる</span>
          </div>
        </div>
      </div>
    </dialog>
  );
}
