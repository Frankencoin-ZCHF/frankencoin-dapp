import { useState } from "react";
import AppCard from "@components/AppCard";
import AppLink from "@components/AppLink";
import ChainLogo from "@components/ChainLogo";
import DataTable, { Column } from "@components/DataTable";
import AddressInput from "@components/Input/AddressInput";
import DateInput from "@components/Input/DateInput";
import { Address, formatUnits, Hash, isAddress } from "viem";
import { ChainId } from "@frankencoin/zchf";
import { useConnection } from "wagmi";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { addr, EMPTY_ARRAY, transferReferencesQuery, TransferReferenceFilter } from "@data";
import { TransferReferenceQuery } from "@frankencoin/api";
import { ContractUrl, formatCurrency, getChain, getChainByChainSelector, shortenAddress, shortenStringAdjust, TxUrl } from "@utils";

const RESET_DATE = new Date(new Date().getUTCFullYear().toString());

const formatDate = (timestamp: number) => {
	const [, month, day, year] = new Date(timestamp * 1000).toDateString().split(" ");
	return `${day} ${month} ${year}`;
};

const COLUMNS: Column<TransferReferenceQuery>[] = [
	{
		header: "Date",
		cell: (r) => (
			<AppLink label={formatDate(r.created)} href={TxUrl(r.txHash as Hash, getChain(r.chainId as ChainId))} external={true} />
		),
		sort: (a, b) => a.created - b.created,
	},
	{
		header: "Sender",
		cell: (r) => {
			const chain = getChain(r.chainId as ChainId);
			return (
				<div className="flex items-center justify-end gap-2">
					<ChainLogo chain={chain.name} size={4} />
					<AppLink label={shortenAddress(r.from as Address)} href={ContractUrl(r.from as Address, chain)} external={true} />
				</div>
			);
		},
		sort: (a, b) => b.from.localeCompare(a.from),
	},
	{
		header: "Recipient",
		cell: (r) => {
			const chain = getChainByChainSelector(r.targetChain);
			return (
				<div className="flex items-center justify-end gap-2">
					<ChainLogo chain={chain.name} size={4} />
					<AppLink label={shortenAddress(r.to as Address)} href={ContractUrl(r.to as Address, chain)} external={true} />
				</div>
			);
		},
		sort: (a, b) => b.to.localeCompare(a.to),
	},
	{
		header: "Reference",
		cell: (r) => shortenStringAdjust(r.reference, 8),
		sort: (a, b) => b.reference.localeCompare(a.reference),
	},
	{
		header: "Amount",
		cell: (r) => `${formatCurrency(formatUnits(BigInt(r.amount), 18))} ZCHF`,
		sort: (a, b) => Number(BigInt(a.amount) - BigInt(b.amount)),
	},
];

// Guard against null/malformed entries from the API (e.g. the { __typename, count } placeholder row):
// the columns dereference these fields directly and would crash the page.
const isComplete = (i: TransferReferenceQuery | null): i is TransferReferenceQuery =>
	i != null && i.created != null && i.txHash != null && i.from != null && i.to != null && i.amount != null;

export default function TransferListTable() {
	const { address } = useConnection();
	const [sender, setSender] = useState<Address | string>("");
	const [recipient, setRecipient] = useState<Address | string>(address || "");
	const [reference, setReference] = useState<string>("");
	const [start, setStart] = useState<Date>(RESET_DATE);
	const [end, setEnd] = useState<Date | string>("Today");

	// without sender and recipient, the whole list is shown (the date range only applies to a filtered search)
	const unfiltered = sender.length == 0 && recipient.length == 0;
	const valid = unfiltered || ((sender.length == 0 || isAddress(sender)) && (recipient.length == 0 || isAddress(recipient)));

	const filter: TransferReferenceFilter = {};
	if (recipient.length > 0 && isAddress(recipient)) filter.to = addr(recipient);
	if (sender.length > 0 && isAddress(sender)) filter.from = addr(sender);
	if (reference.length > 0) filter.reference = reference;
	if (!unfiltered) {
		filter.start = Math.floor(start.getTime() / 1000);
		// @dev: the API end is exclusive, the picked day is inclusive
		if (typeof end != "string") filter.end = Math.floor(end.getTime() / 1000) + 24 * 60 * 60;
	}

	const { data } = useQuery({ ...transferReferencesQuery(filter, valid), placeholderData: keepPreviousData });
	const fetchedList = data ?? EMPTY_ARRAY;

	const rows = fetchedList.filter(isComplete);

	const errorSender = () => {
		if (sender == "" || isAddress(sender)) return "";
		else return "Invalid sender address";
	};

	const errorRecipient = () => {
		if (recipient == "" || isAddress(recipient)) return "";
		else return "Invalid recipient address";
	};

	return (
		<div className="grid gap-4">
			<AppCard>
				<div className="grid md:grid-cols-2 gap-4">
					<AddressInput
						label="Sender"
						placeholder="Enter sender address here"
						value={sender}
						onChange={setSender}
						error={errorSender()}
						limitLabel={address != undefined ? shortenAddress(address) : undefined}
						own={address}
						reset={""}
					/>
					<AddressInput
						label="Recipient"
						placeholder="Enter recipient address here"
						value={recipient}
						onChange={setRecipient}
						error={errorRecipient()}
						limitLabel={address != undefined ? shortenAddress(address) : undefined}
						own={address}
						reset={""}
					/>
					<DateInput label="From" value={start} onChange={(d) => d && setStart(d)} />
					<DateInput
						label="To (inclusive)"
						value={end === "Today" ? new Date() : (end as Date)}
						onChange={(d) => {
							if (d) {
								const dateWithZeroTime = new Date(d);
								dateWithZeroTime.setUTCHours(0, 0, 0, 0);
								setEnd(dateWithZeroTime);
							}
						}}
						output={end === "Today" ? end : undefined}
						reset={end === "Today" ? undefined : new Date()}
						onReset={() => setEnd("Today")}
					/>
					<AddressInput label="Reference" placeholder="Reference (if any)" value={reference} onChange={setReference} />
				</div>
			</AppCard>

			<DataTable
				rows={rows}
				columns={COLUMNS}
				rowKey={(r) => `${r.chainId}-${r.count}`}
				defaultSort="Date"
				empty="No transfer references found..."
			/>
		</div>
	);
}
