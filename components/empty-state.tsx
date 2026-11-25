export function EmptyState({ title, body }: { title: string; body: string }) {
	return (
		<div
			role="status"
			className="border border-dashed border-line bg-surface px-6 py-10"
		>
			<p className="display text-2xl">{title}</p>
			<p className="mt-2 max-w-prose text-muted">{body}</p>
		</div>
	);
}
