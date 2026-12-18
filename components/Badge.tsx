import { ReactNode } from "react";

export type BadgeTone = "neutral" | "info" | "success" | "warning" | "danger";

const TONES: Record<BadgeTone, string> = {
	neutral: "bg-gray-100 text-gray-700",
	info: "bg-blue-100 text-blue-700",
	success: "bg-green-100 text-green-700",
	warning: "bg-amber-100 text-amber-800",
	danger: "bg-red-100 text-red-700",
};

interface Props {
	tone?: BadgeTone;
	className?: string;
	children?: ReactNode;
}

/** Small status pill: "Open", "Expired", "Challenged", ... */
export default function Badge({ tone = "neutral", className = "", children }: Props) {
	return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${TONES[tone]} ${className}`}>{children}</span>;
}
