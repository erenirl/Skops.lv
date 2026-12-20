import {
	Monitor,
	Cpu,
	MemoryStick,
	HardDrive,
	CircuitBoard,
	Layers,
	Package
} from '@lucide/svelte';
import type { Component } from 'svelte';

export const PLACEHOLDER_IMAGE_DATA_URI =
	"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 240' fill='none'%3E%3Crect width='320' height='240' rx='12' fill='%23F6F5F1'/%3E%3Crect x='96' y='58' width='128' height='96' rx='10' stroke='%23D5CFC2' stroke-width='4' fill='%23FFFFFF'/%3E%3Cpath d='M122 132l24-28 20 22 16-18 16 24H122z' fill='%23ECEAE2'/%3E%3Ccircle cx='144' cy='86' r='8' fill='%23F3DEC0'/%3E%3Crect x='132' y='168' width='56' height='8' rx='4' fill='%23E6E2D8'/%3E%3C/svg%3E";

export function handleImageError(event: Event): void {
	const img = event.currentTarget as HTMLImageElement | null;
	if (!img || img.dataset.fallbackApplied === '1') return;
	img.dataset.fallbackApplied = '1';
	img.src = PLACEHOLDER_IMAGE_DATA_URI;
}

export function getCategoryIcon(slugOrIcon: string): Component {
	switch (slugOrIcon) {
		case 'monitors':
		case 'monitor':
			return Monitor;
		case 'gpus':
		case 'gpu':
			return Layers;
		case 'cpus':
		case 'cpu':
			return Cpu;
		case 'ram':
		case 'memory':
			return MemoryStick;
		case 'ssds':
		case 'ssd':
		case 'storage':
			return HardDrive;
		case 'motherboards':
		case 'motherboard':
			return CircuitBoard;
		default:
			return Package;
	}
}

export function safeExternalUrl(url: string | null | undefined): string {
	if (!url) return '#';
	const trimmed = url.trim();
	if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
		return trimmed;
	}
	return '#';
}
