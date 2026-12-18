import { ReactNode } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleCheck, faCircleExclamation, faCircleInfo, faTriangleExclamation } from "@fortawesome/free-solid-svg-icons";

export type NoticeTone = "info" | "warning" | "error" | "success";

const TONES: Record<NoticeTone, { box: string; icon: typeof faCircleInfo }> = {
	info: { box: "border-blue-200 bg-blue-50 text-blue-800", icon: faCircleInfo },
	warning: { box: "border-amber-300 bg-amber-50 text-amber-900", icon: faTriangleExclamation },
	error: { box: "border-red-200 bg-red-50 text-red-800", icon: faCircleExclamation },
	success: { box: "border-green-200 bg-green-50 text-green-800", icon: faCircleCheck },
};

interface Props {
	tone?: NoticeTone;
	title?: string;
	/** Right aligned action, e.g. a button or link. */
	action?: ReactNode;
	className?: string;
	children?: ReactNode;
}

/** Inline message box for hints, warnings and errors. Use it instead of hand-made colored boxes. */
export default function Notice({ tone = "info", title, action, className = "", children }: Props) {
	const { box, icon } = TONES[tone];

	return (
		<div role={tone === "error" || tone === "warning" ? "alert" : "status"} className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm ${box} ${className}`}>
			<FontAwesomeIcon icon={icon} className="mt-0.5 shrink-0" />
			<div className="flex-1 min-w-0">
				{title && <div className="font-semibold">{title}</div>}
				<div>{children}</div>
			</div>
			{action && <div className="shrink-0">{action}</div>}
		</div>
	);
}
