import { formatCurrency } from "@utils";
import { formatUnits, parseUnits } from "viem";
import { useState } from "react";

interface Props {
	label?: string;
	value: bigint; // current liquidation price as bigint
	digit?: number; // decimals for value, sliderMin/Max/Source, min/max/reset
	sliderMin: bigint; // left edge of the slider track
	sliderMax: bigint; // right edge of the slider track
	sliderSource: bigint; // "source" marker position (true value)
	min?: bigint; // "Min" button target value
	max?: bigint; // "Max" button target value
	reset?: bigint; // "Reset" button target value
	onChange: (value: bigint) => void;
	onMin?: () => void;
	onMax?: () => void;
	onReset?: () => void;
	symbol?: string;
	disabled?: boolean;
	error?: string;
	warning?: string;
	note?: string;
	limit?: bigint;
	limitDigit?: bigint | number;
	limitLabel?: string;
	limitUnit?: string;
	limitCurrency?: string;
}

export default function LiquidationSlider({
	label,
	value,
	digit = 18,
	sliderMin,
	sliderMax,
	sliderSource,
	min,
	max,
	reset,
	onChange,
	onMin = () => {},
	onMax = () => {},
	onReset = () => {},
	symbol = "ZCHF",
	disabled,
	error,
	warning,
	note,
	limit = 0n,
	limitDigit = 18n,
	limitLabel,
	limitUnit,
	limitCurrency,
}: Props) {
	const [inputText, setInputText] = useState<string | null>(null);

	const valueNum = Number(formatUnits(value, digit));
	const sliderMinNum = Number(formatUnits(sliderMin, digit));
	const sliderMaxNum = Number(formatUnits(sliderMax, digit));
	const sliderSourceNum = Number(formatUnits(sliderSource, digit));

	const scale = Math.max(sliderMaxNum - sliderMinNum, 1e-10);
	const valuePct = Math.min(100, Math.max(0, ((valueNum - sliderMinNum) / scale) * 100));
	const sourcePct = Math.min(100, Math.max(0, ((sliderSourceNum - sliderMinNum) / scale) * 100));

	const canShowButtons = !disabled;

	return (
		<div>
			<div
				className={`group border-card-input-border ${
					disabled ? "bg-card-input-disabled" : "hover:border-card-input-hover"
				} focus-within:!border-card-input-focus text-text-secondary border-2 rounded-lg px-3 py-1 transition-colors`}
			>
				{/* Label row */}
				<div className="flex items-center my-1">
					<span className="flex-1 text-card-input-label">{label ?? "Liquidation price"}</span>
					{inputText !== null ? (
						<div className="flex items-center gap-1">
							<input
								type="text"
								className="font-bold text-lg text-text-primary text-right bg-transparent outline-none w-32"
								value={inputText}
								autoFocus
								onChange={(e) => setInputText(e.target.value)}
								onBlur={() => {
									try {
										onChange(parseUnits(inputText || "0", digit));
									} catch {}
									setInputText(null);
								}}
								onKeyDown={(e) => {
									if (e.key === "Enter") (e.target as HTMLInputElement).blur();
									if (e.key === "Escape") setInputText(null);
								}}
							/>
							<span className="text-text-primary font-bold text-lg">{symbol}</span>
						</div>
					) : (
						<span
							className="font-bold text-lg text-text-primary cursor-text hover:text-card-input-focus"
							onClick={() => !disabled && setInputText(formatUnits(value, digit))}
						>
							{formatCurrency(formatUnits(value, digit))} {symbol}
						</span>
					)}
				</div>

				{/* Slider area */}
				<div className="relative" style={{ paddingTop: "0.5rem", paddingBottom: "0.5rem" }}>
					{/* Source marker label above track */}
					<div
						className={`absolute -top-1 text-xs font-bold -translate-x-1/2 ${
							sourcePct < 38 ? "text-green-500" : "text-orange-400"
						}`}
						style={{ left: `${sourcePct}%` }}
					>
						Reference
					</div>

					{/* Track + thumb container */}
					<div className="relative h-8 flex items-center">
						{/* Gradient track */}
						<div className="absolute inset-x-0 h-3 rounded-full overflow-hidden">
							{/* Full risk gradient spanning 0–100% of track */}
							<div
								className="absolute inset-0"
								style={{ background: `linear-gradient(to right, #22c55e 0%, #eab308 50%, #f97316 100%)` }}
							/>
							{/* Grey cover from source marker to end */}
							<div className="absolute top-0 bottom-0 bg-gray-300" style={{ left: `${sourcePct}%`, right: 0 }} />
							{/* Source line marker */}
							<div className="absolute top-0 bottom-0 w-0.5 bg-white/70" style={{ left: `${sourcePct}%` }} />
						</div>

						{/* Thumb */}
						<div
							className="absolute w-5 h-5 rounded-full bg-white border-2 border-gray-300 shadow-md pointer-events-none -translate-x-1/2"
							style={{ left: `${valuePct}%` }}
						/>

						{/* Invisible native range input for event handling */}
						<input
							type="range"
							className="absolute inset-0 w-full opacity-0 cursor-pointer"
							min={sliderMinNum}
							max={sliderMaxNum}
							step={(sliderMaxNum - sliderMinNum) / 1000}
							value={valueNum}
							disabled={disabled}
							onChange={(e) => {
								const raw = e.target.value;
								const [intPart, fracPart = ""] = raw.split(".");
								const trimmed = fracPart ? `${intPart}.${fracPart.slice(0, digit)}` : intPart;
								onChange(parseUnits(trimmed, digit));
							}}
						/>
					</div>
				</div>

				{/* Bottom row */}
				<div className="flex flex-row gap-2 py-1">
					<div className="flex flex-row gap-2 flex-1">
						{limitLabel != undefined && (
							<>
								<div className="text-text-secondary flex-shrink-0">{limitLabel}</div>
								<div className="text-text-primary truncate min-w-0 overflow-hidden">
									{formatCurrency(formatUnits(limit, Number(limitDigit)))}
									{limitUnit}
									{limitCurrency && ` ${limitCurrency}`}
								</div>
							</>
						)}
					</div>
					<div className="flex flex-row gap-2">
						{canShowButtons && min != undefined && min !== value && min !== max && (
							<div
								className="text-card-input-min cursor-pointer hover:text-card-input-focus font-extrabold"
								onClick={() => {
									onChange(min);
									onMin();
								}}
							>
								Min
							</div>
						)}
						{canShowButtons && reset != undefined && reset !== value && reset !== min && reset !== max && (
							<div
								className="text-card-input-reset cursor-pointer hover:text-card-input-focus font-extrabold"
								onClick={() => {
									onChange(reset);
									onReset();
								}}
							>
								Reset
							</div>
						)}
						{canShowButtons && max != undefined && max !== value && (
							<div
								className="text-card-input-max cursor-pointer hover:text-card-input-focus font-extrabold"
								onClick={() => {
									onChange(max);
									onMax();
								}}
							>
								Max
							</div>
						)}
					</div>
				</div>
			</div>

			{error ? (
				<div className="flex my-2 px-3.5 text-text-warning">{error}</div>
			) : warning ? (
				<div className="flex my-2 px-3.5 text-amber-500">{warning}</div>
			) : (
				<div className="flex my-2 px-3.5">{note}</div>
			)}
		</div>
	);
}
