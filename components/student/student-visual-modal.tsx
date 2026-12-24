"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import type { CurriculumTopic, SchoolSubject } from "@/src/core";
import { TopicVisualPanel } from "@/components/visuals/topic-visual-panel";

export interface StudentVisualModalProps {
	topic: CurriculumTopic | null;
	subject?: SchoolSubject | null;
	onClose: () => void;
}

export function StudentVisualModal({
	topic,
	subject,
	onClose,
}: StudentVisualModalProps) {
	useEffect(() => {
		if (!topic) return;
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				onClose();
			}
		};
		document.addEventListener("keydown", handleKeyDown);
		return () => document.removeEventListener("keydown", handleKeyDown);
	}, [topic, onClose]);

	if (!topic) return null;

	return (
		<div
			role="dialog"
			aria-modal="true"
			aria-labelledby="student-visual-modal-title"
			data-testid="student-visual-modal"
			onClick={(event) => {
				if (event.target === event.currentTarget) {
					onClose();
				}
			}}
			className="fixed inset-0 z-50 flex items-center justify-center bg-[#09090b]/45 p-4 backdrop-blur-[2px]"
		>
			<div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-[#e8e8e8] bg-white text-[#09090b] shadow-2xl">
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
						<h2
							id="student-visual-modal-title"
							className="truncate font-title text-xl font-bold tracking-tight text-[#09090b] md:text-2xl"
						>
							{topic.title}
						</h2>
						{topic.description ? (
							<p className="line-clamp-2 text-sm text-[#52525b]">
								{topic.description}
							</p>
						) : null}
					</div>

					<button
						type="button"
						onClick={onClose}
						aria-label="Grafik schließen"
						className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-[#e8e8e8] bg-[#f5f1ed] text-[#09090b] transition-colors hover:bg-[#eae4dc]"
					>
						<X className="size-4" />
					</button>
				</header>

				<div className="flex-1 overflow-y-auto bg-[#faf8f5] p-5 md:p-6">
					<TopicVisualPanel
						visualIds={topic.visualIds}
						subjectId={topic.subjectId}
						topicTitle={topic.title}
						defaultExpanded
					/>
				</div>
			</div>
		</div>
	);
}
