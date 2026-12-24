/**
 * LhMark — the custom LernWerk emblem: a Swiss teal rounded badge with an open
 * book base, rising knowledge-graph branches, and a warm terracotta discovery
 * node. Crisp at 16px, 28px, and 128px with zero external asset fetches.
 */
export function LhMark({ className = "" }: { className?: string }) {
	return (
		<svg
			viewBox="0 0 128 128"
			fill="none"
			className={className}
			aria-hidden="true"
		>
			<rect width="128" height="128" rx="30" fill="#297679" />
			<rect x="4" y="4" width="120" height="120" rx="26" fill="#3cb7ba" fillOpacity="0.28" />
			<path
				d="M26 88C26 84 29 81 33 81H56C60.5 81 64 84 64 88.5C64 84 67.5 81 72 81H95C99 81 102 84 102 88V94C102 96.5 100 98 97.5 98H71C67 98 64 100 64 102C64 100 61 98 57 98H30.5C28 98 26 96.5 26 94V88Z"
				fill="#ffffff"
			/>
			<path d="M64 82V42" stroke="#ffffff" strokeWidth="7" strokeLinecap="round" />
			<path d="M64 64L42 48" stroke="#ffffff" strokeWidth="6.5" strokeLinecap="round" />
			<path d="M64 58L86 44" stroke="#ffffff" strokeWidth="6.5" strokeLinecap="round" />
			<circle cx="40" cy="46" r="8.5" fill="#ecffff" stroke="#ffffff" strokeWidth="3" />
			<circle cx="88" cy="42" r="8.5" fill="#ecffff" stroke="#ffffff" strokeWidth="3" />
			<circle cx="64" cy="31" r="11" fill="#ed9a62" stroke="#ffffff" strokeWidth="3.5" />
		</svg>
	);
}
