import { faTriangleExclamation } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { ReactNode } from "react";

/** Full-width warning strip for app-wide notices. */
export default function AppBanner({ children }: { children: ReactNode }) {
	return (
		<div
			role="status"
			className="flex items-center justify-center gap-2 border-b border-amber-300 bg-amber-50 text-amber-900 px-4 py-2 text-sm text-center"
		>
			<FontAwesomeIcon icon={faTriangleExclamation} />
			<span>{children}</span>
		</div>
	);
}
