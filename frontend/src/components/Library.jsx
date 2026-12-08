import React, { useMemo, useState, useRef, useEffect } from 'react';
import { demoLibrary } from '../data/demoLibrary';
import {
  Aperture,
  CalendarDays,
  ChevronRight,
  Clapperboard,
  Play,
  Search,
  Users,
  X,
} from 'lucide-react';
import { shortTeam } from '../lib/matchView';
import { teamAccent, teamStyle } from '../lib/teamColors';

const RESULT_PAGE_SIZE = 36;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatDate(value = '') {
  const [year, month, day] = String(value).split('-');
  if (!year || !month || !day) return value || 'Date unavailable';
  return `${Number(day)} ${MONTHS[Number(month) - 1] || month} ${year}`;
}

function shortVenue(venue = '') {
  return venue.split(',')[0] || 'Venue unavailable';
}

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function MatchCard({ match, onOpen, busy }) {
  return (
    <article className="match-card" style={teamStyle(match.team1, match.team2)}>
      <button
        type="button"
        className="match-card-hit"
        onClick={() => onOpen(match)}
        disabled={busy}
        aria-label={`${match.static_preview ? 'Preview match' : 'Watch replay'}: ${match.team1} versus ${match.team2}, ${match.season}`}
      >
        <span className="match-card-art" aria-hidden="true">
          <span className="match-card-code">{shortTeam(match.team1)}</span>
          <span className="match-card-vs">vs</span>
          <span className="match-card-code">{shortTeam(match.team2)}</span>
          <span className="match-card-play">
            {match.static_preview ? <ChevronRight size={18} /> : <Play size={15} fill="currentColor" />}
          </span>
        </span>
        <span className="match-card-body">
          {import.meta.env.VITE_STATIC_MATCH_PREVIEWS === 'true' && <span className={`match-availability${match.static_preview ? '' : ' interactive'}`}>{match.static_preview ? 'Static preview' : 'Interactive demo'}</span>}
          <span className="match-card-teams">
            {match.team1}
            <em>v</em>
            {match.team2}
          </span>
          <span className="match-card-meta">
            <span>{match.season}</span>
            {match.stage && <span className="match-card-stage">{match.stage}</span>}
            <span>{formatDate(match.match_date)}</span>
          </span>
          <span className="match-card-venue">{shortVenue(match.venue)}</span>
        </span>
      </button>
      {busy && <span className="match-card-busy">Opening replay…</span>}
    </article>
  );
}

function Hero({ match, onOpen, busy }) {
  return (
    <section className="library-hero" id="featured-demo" style={teamStyle(match.team1, match.team2)}>
      <div className="hero-art" aria-hidden="true">
        <span className="hero-code hero-code-a">{shortTeam(match.team1)}</span>
        <span className="hero-code hero-code-b">{shortTeam(match.team2)}</span>
        <span className="hero-lens">
          <Aperture size={210} strokeWidth={0.55} />
        </span>
      </div>

      <div className="hero-content">
        <span className="hero-kicker">
          <span className="pulse-dot" />
          Featured replay{match.stage ? ` · ${match.stage}` : ''}
        </span>
        <h1 className="hero-title">
          {match.team1}
          <span className="hero-vs">vs</span>
          {match.team2}
        </h1>
        <p className="hero-meta">
          {match.season} season · {formatDate(match.match_date)} · {shortVenue(match.venue)}
        </p>
        <p className="hero-line">
          Ball-by-ball replay with a live Normal catch-up and an Analyst rail. Inspect any
          delivery without leaving the broadcast.
        </p>
        <div className="hero-actions">
          <button type="button" className="hero-cta" onClick={() => onOpen(match)} disabled={busy}>
            <Play size={16} fill="currentColor" />
            {busy ? 'Opening replay…' : 'Watch replay'}
          </button>
          <span className="hero-source">Replay verified · simulated feed</span>
        </div>
      </div>
    </section>
  );
}

function Shelf({ id, title, subtitle, matches, onOpen, openingMatchId }) {
  if (!matches.length) return null;
  return (
    <section className="shelf" id={`shelf-${id}`}>
      <div className="shelf-head">
        <div>
          <h2 className="shelf-title">{title}</h2>
          <p className="shelf-sub">{subtitle}</p>
        </div>
        <span className="shelf-count">{matches.length} {matches.some(match => match.static_preview) ? 'matches' : 'replays'}</span>
      </div>
      <div className="shelf-row">
        {matches.map((match) => (
          <MatchCard
            key={match.match_id}
            match={match}
            onOpen={onOpen}
            busy={String(openingMatchId) === match.match_id}
          />
        ))}
      </div>
    </section>
  );
}

function LibrarySkeleton() {
  return (
    <div className="library-loading" role="status" aria-live="polite">
      <div className="skeleton skeleton-hero" />
      {[0, 1].map((row) => (
        <div className="skeleton-row" key={row}>
          <div className="skeleton skeleton-heading" />
          <div className="skeleton-cards">
            {[0, 1, 2, 3].map((card) => (
              <div className="skeleton skeleton-card" key={card} />
            ))}
          </div>
        </div>
      ))}
      <span className="library-loading-label">Loading the replay library…</span>
    </div>
  );
}

export default function Library({
  library: sourceLibrary,
  isLoading,
  error,
  onRetry,
  onOpenMatch,
  openingMatchId,
}) {
  const [query, setQuery] = useState('');
  const [season, setSeason] = useState('all');
  const [team, setTeam] = useState(null);
  const [visible, setVisible] = useState(RESULT_PAGE_SIZE);
  const staticPreviews = import.meta.env.VITE_STATIC_MATCH_PREVIEWS === 'true';
  const library = useMemo(() => demoLibrary(sourceLibrary, staticPreviews), [sourceLibrary, staticPreviews]);
  const [preview, setPreview] = useState(null);
  const previewDialog = useRef(null);
  useEffect(() => {
    if (!preview) return;
    const opener = document.activeElement;
    const dialog = previewDialog.current;
    dialog.showModal();
    return () => { dialog.close(); opener?.focus(); };
  }, [preview]);
  const openMatch = match => match.static_preview ? setPreview(match) : onOpenMatch(match);

  const catalog = useMemo(() => library?.catalog || [], [library]);
  const collections = library?.collections || [];
  const teams = library?.teams || [];
  const seasons = library?.seasons || [];

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return catalog.filter((match) => {
      if (season !== 'all' && match.season !== season) return false;
      if (team && match.team1 !== team && match.team2 !== team) return false;
      if (!needle) return true;
      const haystack = [
        match.team1,
        match.team2,
        shortTeam(match.team1),
        shortTeam(match.team2),
        match.venue,
        match.city,
        match.season,
        match.stage,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [catalog, query, season, team]);

  const hasFilters = Boolean(query.trim()) || season !== 'all' || Boolean(team);

  const resetPaging = () => setVisible(RESULT_PAGE_SIZE);

  // Team chips sit far down the page; bring the filtered results into view.
  const scrollToResults = () => {
    if (typeof window === 'undefined' || window.scrollY === 0) return;
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };

  const scrollToSection = (id) => {
    const target = document.getElementById(id);
    if (!target) return;
    target.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  const clearFilters = () => {
    setQuery('');
    setSeason('all');
    setTeam(null);
    resetPaging();
  };

  const featured = library?.featured;

  return (
    <div className="library-shell">
      <header className="library-nav">
        <div className="library-brand">
          <Aperture size={22} className="brand-icon" aria-hidden="true" />
          <span className="brand-wordmark">MatchLens</span>
          <span className="library-tagline">See beyond the score.</span>
        </div>

        <nav className="library-links" aria-label="Library sections">
          {staticPreviews ? <>
            <button type="button" onClick={() => scrollToSection('featured-demo')}>Featured demo</button>
            <button type="button" onClick={() => scrollToSection('shelf-previews')}>Match collection</button>
          </> : <>
          <button type="button" onClick={() => scrollToSection('shelf-finals')}>
            Finals
          </button>
          <button type="button" onClick={() => scrollToSection('shelf-chases')}>
            Close chases
          </button>
          <button type="button" onClick={() => scrollToSection('shelf-recent')}>
            Recent
          </button>
          </>}
          <button type="button" onClick={() => scrollToSection('team-browse')}>
            Teams
          </button>
        </nav>

        <div className="library-tools">
          <div className="search-field">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                resetPaging();
              }}
              placeholder="Search teams, venues, seasons"
              aria-label="Search replays"
            />
            {query && (
              <button
                type="button"
                className="search-clear"
                onClick={() => {
                  setQuery('');
                  resetPaging();
                }}
                aria-label="Clear search"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <label className="season-field">
            <CalendarDays size={14} aria-hidden="true" />
            <select
              value={season}
              onChange={(event) => {
                setSeason(event.target.value);
                resetPaging();
              }}
              aria-label="Filter by season"
            >
              <option value="all">All seasons</option>
              {seasons.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      {error && (
        <div className="connection-banner library-banner" role="alert">
          <div className="connection-banner-text">
            <strong>Replay library unavailable</strong>
            <span>{error}</span>
          </div>
          <button type="button" className="connection-retry" onClick={onRetry} disabled={isLoading}>
            {isLoading ? 'Loading…' : 'Retry'}
          </button>
        </div>
      )}

      {isLoading && !library && <LibrarySkeleton />}

      {library && (
        <main className="library-main">
          {hasFilters ? (
            <section className="library-results" aria-live="polite">
              <div className="results-head">
                <div>
                  <h2 className="results-title">
                    {team ? team : query.trim() ? `Results for “${query.trim()}”` : 'Replay library'}
                  </h2>
                  <p className="results-sub">
                    {filtered.length} {staticPreviews ? '' : 'replay-verified '}{filtered.length === 1 ? 'match' : 'matches'}
                    {season !== 'all' ? ` · IPL ${season}` : ''}
                  </p>
                </div>
                <button type="button" className="results-clear" onClick={clearFilters}>
                  Clear filters
                  <X size={13} />
                </button>
              </div>

              {filtered.length === 0 ? (
                <div className="results-empty">
                  <Clapperboard size={22} aria-hidden="true" />
                  <p>{staticPreviews ? 'No matches found for these filters.' : 'No replay-verified match matches these filters.'}</p>
                  <button type="button" className="results-clear" onClick={clearFilters}>
                    Reset search
                  </button>
                </div>
              ) : (
                <>
                  <div className="results-grid">
                    {filtered.slice(0, visible).map((match) => (
                      <MatchCard
                        key={match.match_id}
                        match={match}
                        onOpen={openMatch}
                        busy={String(openingMatchId) === match.match_id}
                      />
                    ))}
                  </div>
                  {filtered.length > visible && (
                    <button
                      type="button"
                      className="results-more"
                      onClick={() => setVisible((value) => value + RESULT_PAGE_SIZE)}
                    >
                      Show more replays
                      <ChevronRight size={14} />
                    </button>
                  )}
                </>
              )}
            </section>
          ) : (
            <>
              {featured && (
                <Hero
                  match={featured}
                  onOpen={openMatch}
                  busy={String(openingMatchId) === featured.match_id}
                />
              )}

              {collections.map((collection) => (
                <Shelf
                  key={collection.id}
                  id={collection.id}
                  title={collection.title}
                  subtitle={collection.subtitle}
                  matches={collection.matches}
                  onOpen={openMatch}
                  openingMatchId={openingMatchId}
                />
              ))}

              <section className="team-browse" id="team-browse">
                <div className="shelf-head">
                  <div>
                    <h2 className="shelf-title">
                      <Users size={16} aria-hidden="true" />
                      Browse by team
                    </h2>
                    <p className="shelf-sub">
                      {staticPreviews ? 'Teams in the demo collection' : 'Every franchise with a replay in the archive'}
                    </p>
                  </div>
                  {team && (
                    <button
                      type="button"
                      className="results-clear"
                      onClick={() => {
                        setTeam(null);
                        resetPaging();
                        scrollToResults();
                      }}
                    >
                      Clear team
                      <X size={13} />
                    </button>
                  )}
                </div>
                <div className="team-grid">
                  {teams.map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      className={`team-chip${team === item.name ? ' active' : ''}`}
                      style={{ '--team': teamAccent(item.name) }}
                      onClick={() => {
                        setTeam(item.name);
                        resetPaging();
                        scrollToResults();
                      }}
                      aria-pressed={team === item.name}
                    >
                      <span className="team-chip-dot" aria-hidden="true" />
                      <span className="team-chip-name">{item.name}</span>
                      <span className="team-chip-count">{item.matches}</span>
                    </button>
                  ))}
                </div>
              </section>
            </>
          )}

          <footer className="library-footer">
            <span>
              {staticPreviews ? '5 matches · 1 interactive demo · 4 static previews' : `${library.total_available.toLocaleString('en-IN')} replay-verified matches · ball-by-ball archive`}
            </span>
            <span className="library-footer-dot" aria-hidden="true" />
            <span>Simulated replays, not live streaming</span>
          </footer>
        </main>
      )}
      <dialog ref={previewDialog} className="match-preview-dialog" aria-labelledby="preview-title" onClose={() => setPreview(null)}>
        {preview && <>
          <div className="preview-heading"><span className="match-availability">Static match preview</span><button type="button" aria-label="Close match preview" onClick={() => setPreview(null)}><X size={20} /></button></div>
          <h2 id="preview-title">{preview.team1} <span>vs</span> {preview.team2}</h2>
          <p className="preview-meta">IPL {preview.season}{preview.stage ? ` · ${preview.stage}` : ''} · {formatDate(preview.match_date)}</p>
          <p className="preview-meta">{preview.venue}</p>
          <p>This match is a static preview. To try replay controls, AI catch-up and Analyst mode, open the Mumbai Indians vs Royal Challengers Bengaluru demo.</p>
          <button type="button" className="hero-cta" onClick={() => { setPreview(null); onOpenMatch(library.featured); }} disabled={Boolean(openingMatchId)}>Open RCB–MI demo <ChevronRight size={18} /></button>
        </>}
      </dialog>
    </div>
  );
}
