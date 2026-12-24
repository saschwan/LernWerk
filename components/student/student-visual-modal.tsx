"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import type { CurriculumTopic, SchoolSubject } from "@/src/core";
import { TopicVisualPanel } from "@/components/visuals/topic-visual-panel";

export interface StudentVisualModalProps {
	topic: CurriculumTopic | null;
	subject?: SchoolSubject | null;
	onClose: () => void;
}

function isOutsideDialog(event: PointerEvent, dialog: HTMLDialogElement): boolean {
	const r = dialog.getBoundingClientRect();
	return (
		event.clientX < r.left ||
		event.clientX > r.right ||
		event.clientY < r.top ||
		event.clientY > r.bottom
	);
}

export function StudentVisualModal({
	topic,
	subject,
	onClose,
}: StudentVisualModalProps) {
	const dialogRef = useRef<HTMLDialogElement>(null);
	const titleId = useId();
	const onCloseRef = useRef(onClose);
	onCloseRef.current = onClose;

	// Native <dialog> top-layer modal via showModal() with light-dismiss fallback
	// when `closedby="any"` is unsupported (Safari).
	useEffect(() => {
		const dialog = dialogRef.current;
		if (!dialog) return;

		if (topic) {
			if (!dialog.open) dialog.showModal();
		} else if (dialog.open) {
			dialog.close();
		}
	}, [topic]);

	useEffect(() => {
		const dialog = dialogRef.current;
		if (!dialog) return;

		const handleClose = () => {
			dialog.returnValue = "";
			onCloseRef.current();
		};
		dialog.addEventListener("close", handleClose);

		// Fallback for browsers without native `closedby="any"`.
		let pressedOutside = false;
		const supportsClosedBy = typeof HTMLDialogElement !== "undefined" && "closedBy" in HTMLDialogElement.prototype;
		const handlePointerDown = (event: PointerEvent) => {
			if (!supportsClosedBy && dialog.open) {
				pressedOutside = isOutsideDialog(event, dialog);
			}
		};
		const handlePointerUp = (event: PointerEvent) => {
			if (!supportsClosedBy && dialog.open && pressedOutside && isOutsideDialog(event, dialog)) {
				dialog.close();
			}
			pressedOutside = false;
		};
		dialog.addEventListener("pointerdown", handlePointerDown);
		dialog.addEventListener("pointerup", handlePointerUp);

		return () => {
			dialog.removeEventListener("close", handleClose);
			dialog.removeEventListener("pointerdown", handlePointerDown);
			dialog.removeEventListener("pointerup", handlePointerUp);
		};
	}, []);

	return (
		<dialog
			ref={dialogRef}
			aria-labelledby={titleId}
			data-testid="student-visual-modal"
			{...({ closedby: "any" } as Record<string, string>)}
			className="m-auto max-h-[90vh] w-[min(92vw,56rem)] overflow-hidden rounded-3xl border border-[#e8e8e8] bg-white p-0 text-[#09090b] shadow-2xl open:flex open:flex-col"
		>
			{topic ? (
				<>
					<header className="flex items-start justify-between gap-4 border-b border-[#e8e8e8] px-6 py-5">
						<div className="min-w-0 space-y-1">
							{subject ? (
								<div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525b]">
									<span
										className="size-2 shrink-0 rounded-full"
										style={{
											backgroundColor: `hsl(${subject.hue}, 58%, 46%)`,
										}}
									/>
									<span>{subject.name}</span>
								</div>
							) : null}
							<h1
								id={titleId}
								className="truncate font-title text-xl font-bold tracking-tight text-[#09090b] md:text-2xl"
							>
								{topic.title}
							</h1>
							{topic.description ? (
								<p className="line-clamp-2 text-sm text-[#52525b]">
									{topic.description}
								</p>
							) : null}
						</div>

						<form method="dialog">
							<button
								type="submit"
								autoFocus
								aria-label="Grafik schließen"
								className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-[#e8e8e8] bg-[#f5f1ed] text-[#09090b] transition-colors hover:bg-[#eae4dc]"
							>
								<X className="size-4" />
							</button>
						</form>
					</header>

					<div className="flex-1 overflow-y-auto bg-[#faf8f5] p-5 md:p-6">
						<TopicVisualPanel
							visualIds={topic.visualIds}
							subjectId={topic.subjectId}
							topicTitle={topic.title}
							defaultExpanded
						/>
					</div>
				</>
			) : null}
		</dialog>
	);
}
