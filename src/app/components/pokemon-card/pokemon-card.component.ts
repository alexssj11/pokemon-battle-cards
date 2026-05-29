import { Component, Input, Output, EventEmitter, ElementRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { PokemonCard } from '../../models/card.model';

@Component({
  selector: 'app-pokemon-card',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './pokemon-card.component.html',
  styleUrl: './pokemon-card.component.css',
})
export class PokemonCardComponent {
  @Input({ required: true }) card!: PokemonCard;
  @Input() isPlayable = false;
  @Input() isSelected = false;
  @Input() isFlipped = false; // True = Show back of card

  @Output() cardClick = new EventEmitter<PokemonCard>();

  // Tilt and Shimmer custom CSS values
  rotateX = 0;
  rotateY = 0;
  shimmerX = 50;
  shimmerY = 50;
  isHovered = false;

  constructor(private el: ElementRef) {}

  onCardClick() {
    this.cardClick.emit(this.card);
  }

  // Mouse interactivity for 3D Parallax and Foil reflection
  @HostListener('mousemove', ['$event'])
  onMouseMove(event: MouseEvent) {
    if (this.isFlipped) return;
    
    this.isHovered = true;
    const cardEl = this.el.nativeElement.querySelector('.card-container');
    if (!cardEl) return;

    const rect = cardEl.getBoundingClientRect();
    const x = event.clientX - rect.left; // x position within the element
    const y = event.clientY - rect.top;  // y position within the element

    const w = rect.width;
    const h = rect.height;

    // Calculate rotation (-15 to 15 degrees)
    this.rotateX = -((y - h / 2) / (h / 2)) * 12;
    this.rotateY = ((x - w / 2) / (w / 2)) * 12;

    // Calculate shimmer gradient position (0% to 100%)
    this.shimmerX = (x / w) * 100;
    this.shimmerY = (y / h) * 100;
  }

  @HostListener('mouseleave')
  onMouseLeave() {
    this.isHovered = false;
    // Smooth reset to neutral center
    this.rotateX = 0;
    this.rotateY = 0;
    this.shimmerX = 50;
    this.shimmerY = 50;
  }

  // Get dynamic type classes
  getTypeClass(): string {
    return `type-${this.card.type.toLowerCase().replace('é', 'e').replace('í', 'i')}`;
  }

  getEnergyIcons(): string[] {
    return Array(this.card.attachedEnergy).fill('⚡');
  }
}
