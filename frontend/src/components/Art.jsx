// Original line illustrations (wallet, coins, charts). No characters or mascots.
export function HeroArt({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 320 170" role="img" aria-label="Wallet with coins and a rising chart">
      <defs>
        <linearGradient id="hg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffffff" stopOpacity=".95" /><stop offset="1" stopColor="#d9f3ee" stopOpacity=".9" /></linearGradient>
      </defs>
      <circle cx="270" cy="30" r="46" fill="#fff" opacity=".08" /><circle cx="40" cy="140" r="58" fill="#fff" opacity=".07" />
      <g transform="translate(26 30)">
        <rect x="150" y="20" width="14" height="84" rx="4" fill="#fff" opacity=".35" />
        <rect x="172" y="46" width="14" height="58" rx="4" fill="#fff" opacity=".5" />
        <rect x="194" y="2" width="14" height="102" rx="4" fill="#fff" opacity=".7" />
        <rect x="216" y="30" width="14" height="74" rx="4" fill="#fff" opacity=".5" />
        <rect x="0" y="34" width="132" height="86" rx="14" fill="url(#hg1)" />
        <rect x="88" y="62" width="60" height="32" rx="10" fill="#12a37f" /><circle cx="108" cy="78" r="6" fill="#fff" />
        <rect x="12" y="20" width="108" height="20" rx="8" fill="#fff" opacity=".6" />
        <g fill="#fbbf24" stroke="#b45309" strokeWidth="2"><circle cx="30" cy="22" r="14" /><circle cx="62" cy="12" r="11" /></g>
        <text x="30" y="27" textAnchor="middle" fontSize="14" fontWeight="700" fill="#92400e">₹</text>
        <text x="62" y="16" textAnchor="middle" fontSize="11" fontWeight="700" fill="#92400e">₹</text>
      </g>
    </svg>
  );
}

export function EmptyArt() {
  return (
    <svg className="emptyart" viewBox="0 0 120 80" aria-hidden="true">
      <rect x="14" y="40" width="14" height="28" rx="4" fill="currentColor" opacity=".18" />
      <rect x="36" y="26" width="14" height="42" rx="4" fill="currentColor" opacity=".28" />
      <rect x="58" y="14" width="14" height="54" rx="4" fill="currentColor" opacity=".38" />
      <rect x="80" y="32" width="14" height="36" rx="4" fill="currentColor" opacity=".22" />
      <path d="M10 72h100" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".4" />
    </svg>
  );
}
