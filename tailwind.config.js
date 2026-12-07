/** @type {import('tailwindcss').Config} */
const token = (name) => `oklch(var(--${name}) / <alpha-value>)`;

export default {
	content: ["./index.html", "./src/**/*.{vue,js,ts,jsx,tsx}"],
	theme: {
		extend: {
			colors: {
				paper: token("paper"),
				surface: token("surface"),
				sunken: token("sunken"),
				ink: {
					DEFAULT: token("ink"),
					2: token("ink-2"),
					3: token("ink-3"),
				},
				line: token("line"),
				accent: {
					DEFAULT: token("accent"),
					ink: token("accent-ink"),
					soft: token("accent-soft"),
				},
				danger: token("danger"),
				night: {
					DEFAULT: token("night"),
					2: token("night-2"),
				},
				cream: token("cream"),
			},
			fontFamily: {
				sans: ['"Inter"', "ui-sans-serif", "system-ui", "-apple-system", '"Segoe UI"', "sans-serif"],
				display: ['"Bricolage Grotesque"', '"Inter"', "ui-sans-serif", "system-ui", "sans-serif"],
			},
			boxShadow: {
				card: "0 1px 2px oklch(0.25 0.02 40 / 0.06), 0 1px 1px oklch(0.25 0.02 40 / 0.04)",
				lift: "0 12px 32px -12px oklch(0.25 0.03 40 / 0.22), 0 2px 6px oklch(0.25 0.02 40 / 0.06)",
				pop: "0 16px 48px -16px oklch(0.25 0.03 40 / 0.3), 0 2px 8px oklch(0.25 0.02 40 / 0.08)",
			},
			transitionTimingFunction: {
				"out-quart": "cubic-bezier(0.25, 1, 0.5, 1)",
			},
		},
	},
	plugins: [],
};
