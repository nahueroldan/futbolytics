export function EmptyState({ title, body }: { title: string; body: string }) {
	return (
		<div
			role="status"
			className="rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-10"
		>
			<p className="display t-h4">{title}</p>
			<p className="mt-2 max-w-prose text-muted">{body}</p>
		</div>
	);
}
