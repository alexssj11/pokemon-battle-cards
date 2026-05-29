import { Component, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GameStateService } from '../../services/game-state.service';
import { PokemonCard } from '../../models/card.model';
import { PokemonCardComponent } from '../pokemon-card/pokemon-card.component';

@Component({
  selector: 'app-battle-arena',
  standalone: true,
  imports: [CommonModule, PokemonCardComponent],
  templateUrl: './battle-arena.component.html',
  styleUrl: './battle-arena.component.css'
})
export class BattleArenaComponent {
  selectedCardInHand: PokemonCard | null = null;
  animatedPlayerLp = 4000;
  animatedAiLp = 4000;
  private playerLpInterval: any;
  private aiLpInterval: any;

  constructor(public state: GameStateService) {
    // Reaccionar a cambios en Player LP para animarlo en vivo (ticking down/up)
    effect(() => {
      const targetLp = this.state.playerLp();
      if (this.state.gameState() === 'setup') {
        this.animatedPlayerLp = targetLp;
        if (this.playerLpInterval) clearInterval(this.playerLpInterval);
      } else {
        this.animateLp('Player', targetLp);
      }
    });

    // Reaccionar a cambios en AI LP para animarlo en vivo (ticking down/up)
    effect(() => {
      const targetLp = this.state.aiLp();
      if (this.state.gameState() === 'setup') {
        this.animatedAiLp = targetLp;
        if (this.aiLpInterval) clearInterval(this.aiLpInterval);
      } else {
        this.animateLp('AI', targetLp);
      }
    });
  }

  private animateLp(who: 'Player' | 'AI', target: number) {
    const current = who === 'Player' ? this.animatedPlayerLp : this.animatedAiLp;
    if (current === target) return;

    if (who === 'Player') {
      if (this.playerLpInterval) clearInterval(this.playerLpInterval);
      const step = Math.sign(target - current) * Math.max(1, Math.abs(target - current) / 25);
      this.playerLpInterval = setInterval(() => {
        this.animatedPlayerLp += step;
        this.animatedPlayerLp = Math.round(this.animatedPlayerLp);
        
        if ((step > 0 && this.animatedPlayerLp >= target) || (step < 0 && this.animatedPlayerLp <= target)) {
          this.animatedPlayerLp = target;
          clearInterval(this.playerLpInterval);
        }
      }, 20);
    } else {
      if (this.aiLpInterval) clearInterval(this.aiLpInterval);
      const step = Math.sign(target - current) * Math.max(1, Math.abs(target - current) / 25);
      this.aiLpInterval = setInterval(() => {
        this.animatedAiLp += step;
        this.animatedAiLp = Math.round(this.animatedAiLp);
        
        if ((step > 0 && this.animatedAiLp >= target) || (step < 0 && this.animatedAiLp <= target)) {
          this.animatedAiLp = target;
          clearInterval(this.aiLpInterval);
        }
      }, 20);
    }
  }

  // Seleccionar carta en mano
  onHandCardClick(card: PokemonCard) {
    if (this.selectedCardInHand?.id === card.id) {
      this.selectedCardInHand = null;
    } else {
      this.selectedCardInHand = card;
    }
  }

  // Colocación inicial
  placeActiveFromHand() {
    if (!this.selectedCardInHand) return;
    this.state.setPlayerActive(this.selectedCardInHand);
    this.selectedCardInHand = null;
  }

  placeBenchFromHand() {
    if (!this.selectedCardInHand) return;
    this.state.addPlayerBench(this.selectedCardInHand);
    this.selectedCardInHand = null;
  }

  // Asignación de Energía
  attachEnergyToActive() {
    const active = this.state.playerActive();
    if (active) {
      this.state.attachEnergyToCard(active.id, 'Active');
    }
  }

  attachEnergyToBenched(card: PokemonCard, idx: number) {
    this.state.attachEnergyToCard(card.id, 'Bench', idx);
  }

  // Cambio de Fase
  changePhase(phase: 'Principal' | 'Ataque' | 'Final') {
    this.state.changePhase(phase);
  }

  // Activar Habilidades Especiales (Fase Principal)
  activateActiveAbility() {
    const active = this.state.playerActive();
    if (active) {
      this.state.activateSpecialAbility(active.id, 'Active');
    }
  }

  activateBenchAbility(card: PokemonCard, idx: number) {
    this.state.activateSpecialAbility(card.id, 'Bench', idx);
  }

  // Ejecutar Ataque / Declarar Combate (Fase de Ataque)
  declareAttack(idx: number, isBench: boolean = false) {
    this.state.executeCombat(idx, isBench);
  }

  // Promocionar carta de banca al Slot Activo si está vacío
  promoteBenchedToActive(idx: number) {
    this.state.promotePlayerBenchToActive(idx);
  }

  // Salir y Reiniciar
  quitBattle() {
    this.state.showConfirm(
      '¿RENDICIÓN?',
      '¿Estás seguro de que quieres rendirte y volver al menú principal?',
      () => {
        if (this.state.isOnlineMode()) {
          this.state.sendOnlineAction({ type: 'SURRENDER' });
        }
        this.state.gameState.set('home');
      }
    );
  }

  restartBattle() {
    this.state.initializeBattle(this.state.playerDeck());
  }
}
