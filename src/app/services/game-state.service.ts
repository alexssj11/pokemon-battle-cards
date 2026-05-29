import { Injectable, signal, computed } from '@angular/core';
import { PokemonCard } from '../models/card.model';
import { CardDatabaseService } from './card-database.service';
import { SupabaseService } from './supabase.service';

@Injectable({
  providedIn: 'root',
})
export class GameStateService {
  // Señales de estado del juego (Yu-Gi-Oh + Pokémon TCG Hybrid)
  readonly gameState = signal<'home' | 'deck-builder' | 'setup' | 'battle' | 'won' | 'lost' | 'login'>('home');
  readonly currentTurn = signal<'Player' | 'AI' | 'None'>('None');
  readonly currentPhase = signal<'Robo' | 'Principal' | 'Ataque' | 'Final'>('Principal');
  
  // Dificultad Variable: Fácil, Medio, Difícil (Supervivencia)
  readonly difficulty = signal<'Fácil' | 'Medio' | 'Difícil'>('Medio');

  // Puntos de Vida (LP) - Yu-Gi-Oh Rule: Inician en 4000
  readonly playerLp = signal<number>(4000);
  readonly aiLp = signal<number>(4000);
  
  // Decks & Hands (Baraja reducida a 12 cartas)
  readonly playerDeck = signal<PokemonCard[]>([]);
  readonly aiDeck = signal<PokemonCard[]>([]);
  readonly playerHand = signal<PokemonCard[]>([]);
  readonly aiHand = signal<PokemonCard[]>([]);
  
  // Board slots (Máximo 5 cartas en el campo de batalla: 1 Activo + 4 Bancas)
  readonly playerActive = signal<PokemonCard | null>(null);
  readonly aiActive = signal<PokemonCard | null>(null);
  readonly playerBench = signal<PokemonCard[]>([]); // Máximo 4 cartas en la banca
  readonly aiBench = signal<PokemonCard[]>([]);
  
  // Piles & Prizes (Secundario)
  readonly playerDiscard = signal<PokemonCard[]>([]);
  readonly aiDiscard = signal<PokemonCard[]>([]);
  readonly playerPrizeCards = signal<number>(3);
  readonly aiPrizeCards = signal<number>(3);
  
  // Energías & Logs
  readonly playerEnergyToAttach = signal<number>(0);
  readonly hasAttachedEnergyThisTurn = signal<boolean>(false);
  readonly gameLogs = signal<string[]>([]);
  
  // Animaciones y overlays
  readonly activeDamageText = signal<{ target: 'Player' | 'AI' | 'PlayerLP' | 'AILP', value: string } | null>(null);
  readonly activeHealText = signal<{ target: 'Player' | 'AI', value: string } | null>(null);
  readonly isShaking = signal<'Player' | 'AI' | null>(null);

  // Modal interactivo cyberpunk (sin alertas de navegador)
  readonly activeModal = signal<{
    type: 'alert' | 'confirm';
    title: string;
    message: string;
    onAccept: () => void;
    onCancel?: () => void;
  } | null>(null);

  // Sesión de Usuario y Duelos Online
  readonly currentUser = signal<{ id?: string; username: string; email: string } | null>(null);
  readonly userStats = signal<{ wins: number; losses: number }>({ wins: 0, losses: 0 });

  // Señales de Duelo Online Real
  readonly isOnlineMode = signal<boolean>(false);
  readonly isHost = signal<boolean>(false);
  readonly opponentUsername = signal<string>('IA');
  readonly activeRoomId = signal<string | null>(null);
  private roomChannel: any = null;

  private playerAttacksThisTurn: { [cardId: string]: number } = {};
  private playerAbilitiesUsedThisTurn: { [cardId: string]: boolean } = {};

  constructor(private cardDb: CardDatabaseService, public supabaseService: SupabaseService) {
    this.checkActiveSession();
  }

  async registerUser(username: string, email: string, password: string): Promise<{ success: boolean; message: string }> {
    if (this.supabaseService.isConnected()) {
      return await this.supabaseService.register(username, email, password);
    }

    // Fallback Local
    if (!username || !email || !password) {
      return { success: false, message: 'Todos los campos son obligatorios.' };
    }
    
    const usersRaw = localStorage.getItem('pokemon_battle_users');
    let users: any[] = [];
    if (usersRaw) {
      try { users = JSON.parse(usersRaw); } catch (e) { users = []; }
    }
    
    if (users.some(u => u.username.toLowerCase() === username.toLowerCase())) {
      return { success: false, message: 'El nombre de usuario ya está registrado.' };
    }
    if (users.some(u => u.email.toLowerCase() === email.toLowerCase())) {
      return { success: false, message: 'El correo electrónico ya está registrado.' };
    }
    
    const newUser = { username, email, password, wins: 0, losses: 0 };
    users.push(newUser);
    localStorage.setItem('pokemon_battle_users', JSON.stringify(users));
    
    return { success: true, message: 'Usuario registrado localmente.' };
  }

  async loginUser(username: string, password: string): Promise<{ success: boolean; message: string }> {
    if (this.supabaseService.isConnected()) {
      const res = await this.supabaseService.login(username, password);
      if (res.success && res.data) {
        this.currentUser.set({
          id: res.data.id,
          username: res.data.username,
          email: res.data.email
        });
        this.userStats.set({ wins: res.data.wins, losses: res.data.losses });
        this.log(`🔌 Conectado como ${res.data.username} (Supabase)`);
        return { success: true, message: res.message };
      }
      return { success: false, message: res.message };
    }

    // Fallback Local
    if (!username || !password) {
      return { success: false, message: 'Ingresa tu usuario y contraseña.' };
    }
    
    const usersRaw = localStorage.getItem('pokemon_battle_users');
    let users: any[] = [];
    if (usersRaw) {
      try { users = JSON.parse(usersRaw); } catch (e) { users = []; }
    }
    
    const user = users.find(u => u.username.toLowerCase() === username.toLowerCase() && u.password === password);
    if (!user) {
      return { success: false, message: 'Usuario o contraseña incorrectos.' };
    }
    
    this.currentUser.set({ username: user.username, email: user.email });
    this.userStats.set({ wins: user.wins || 0, losses: user.losses || 0 });
    
    // Guardar sesión activa
    localStorage.setItem('pokemon_battle_session', JSON.stringify({ username: user.username, email: user.email }));
    this.log(`💾 Conectado localmente como ${user.username}`);
    
    return { success: true, message: 'Sesión iniciada.' };
  }

  async logout() {
    if (this.supabaseService.isConnected()) {
      await this.supabaseService.logout();
    }
    this.currentUser.set(null);
    this.userStats.set({ wins: 0, losses: 0 });
    localStorage.removeItem('pokemon_battle_session');
    this.gameState.set('home');
    this.log('🚪 Sesión cerrada correctamente.');
  }

  async checkActiveSession() {
    if (this.supabaseService.isConnected()) {
      const user = await this.supabaseService.getActiveUser();
      if (user) {
        this.currentUser.set({
          id: user.id,
          username: user.username,
          email: user.email
        });
        this.userStats.set({ wins: user.wins, losses: user.losses });
        this.log(`🔌 Sesión Supabase restaurada: ${user.username}`);
      } else {
        // Si Supabase está conectado pero no hay sesión en la base de datos,
        // limpiamos cualquier sesión local anterior para evitar conflictos de ID.
        this.currentUser.set(null);
        localStorage.removeItem('pokemon_battle_session');
      }
      return;
    }

    // Fallback Local (solo si Supabase está desconectado)
    const saved = localStorage.getItem('pokemon_battle_session');
    if (saved) {
      try {
        const session = JSON.parse(saved);
        const usersRaw = localStorage.getItem('pokemon_battle_users');
        let users: any[] = [];
        if (usersRaw) {
          try { users = JSON.parse(usersRaw); } catch (e) { users = []; }
        }
        const user = users.find(u => u.username.toLowerCase() === session.username.toLowerCase());
        if (user) {
          this.currentUser.set({ username: user.username, email: user.email });
          this.userStats.set({ wins: user.wins || 0, losses: user.losses || 0 });
        }
      } catch (e) {
        localStorage.removeItem('pokemon_battle_session');
      }
    }
  }

  async recordMatchOutcome(outcome: 'won' | 'lost') {
    const user = this.currentUser();
    if (!user) return;
    
    const isWinner = outcome === 'won';

    if (this.supabaseService.isConnected() && user.id) {
      // 1. Guardar stats en perfil de Supabase
      const stats = await this.supabaseService.recordMatchOutcome(user.id, isWinner);
      if (stats) {
        this.userStats.set(stats);
      }
      // 2. Registrar en historial de Supabase
      await this.supabaseService.addMatchResult(
        user.id,
        user.username,
        this.difficulty() === 'Difícil' ? 'IA Dificil' : 'IA',
        isWinner ? user.username : 'IA',
        this.difficulty()
      );
      this.log(`🎮 Resultado registrado en Supabase.`);
      return;
    }

    // Fallback Local
    const usersRaw = localStorage.getItem('pokemon_battle_users');
    let users: any[] = [];
    if (usersRaw) {
      try { users = JSON.parse(usersRaw); } catch (e) { users = []; }
    }
    
    const idx = users.findIndex(u => u.username.toLowerCase() === user.username.toLowerCase());
    if (idx > -1) {
      if (outcome === 'won') {
        users[idx].wins = (users[idx].wins || 0) + 1;
      } else {
        users[idx].losses = (users[idx].losses || 0) + 1;
      }
      localStorage.setItem('pokemon_battle_users', JSON.stringify(users));
      this.userStats.set({ wins: users[idx].wins, losses: users[idx].losses });
    }
  }

  showAlert(title: string, message: string) {
    this.activeModal.set({
      type: 'alert',
      title,
      message,
      onAccept: () => this.activeModal.set(null)
    });
  }

  showConfirm(title: string, message: string, onAccept: () => void, onCancel?: () => void) {
    this.activeModal.set({
      type: 'confirm',
      title,
      message,
      onAccept: () => {
        onAccept();
        this.activeModal.set(null);
      },
      onCancel: () => {
        if (onCancel) onCancel();
        this.activeModal.set(null);
      }
    });
  }

  log(message: string) {
    this.gameLogs.update(logs => [...logs, message]);
  }

  /**
   * Conecta e inicializa un Duelo Online real 1v1
   */
  startOnlineDuel(roomId: string, isHostUser: boolean, opponentName: string, customPlayerDeck?: PokemonCard[]) {
    // 1. Activar banderas de juego en línea
    this.isOnlineMode.set(true);
    this.isHost.set(isHostUser);
    this.opponentUsername.set(opponentName);
    this.activeRoomId.set(roomId);
    
    // 2. Inicializar el combate local (limpia variables)
    this.initializeBattle(customPlayerDeck);
    
    // 3. Sobrescribir variables de red
    this.isOnlineMode.set(true); // initializeBattle lo apaga, así que lo volvemos a activar!
    this.difficulty.set('Medio');
    this.gameLogs.set([]);
    this.log(`📡 ¡CONECTADO AL DUELO ONLINE 1v1 contra ${opponentName.toUpperCase()}!`);
    
    // 4. El Host va primero por defecto, el Guest va segundo (espera)
    this.currentTurn.set(isHostUser ? 'Player' : 'AI');
    this.currentPhase.set('Principal');
    this.log(isHostUser ? '⭐ ¡Vas primero! Coloca tu carta Activa.' : '⌛ El oponente tiene el primer turno. Esperando...');

    // 5. Conectarse al canal Broadcast de la sala
    if (this.roomChannel) {
      this.supabaseService.unsubscribe(this.roomChannel);
    }
    
    this.roomChannel = this.supabaseService.connectToRoomChannel(roomId, (action) => {
      this.handleIncomingOnlineAction(action);
    });

    // 6. Si eres el Guest, le avisas al Host que ya cargaste
    if (!isHostUser) {
      setTimeout(() => {
        this.sendOnlineAction({
          type: 'GUEST_CONNECTED',
          username: this.currentUser()?.username || 'Guest'
        });
      }, 500);
    }
  }

  /**
   * Envía una acción a través del canal en tiempo real
   */
  sendOnlineAction(action: any) {
    if (this.isOnlineMode() && this.roomChannel) {
      this.supabaseService.sendGameAction(this.roomChannel, action);
    }
  }

  /**
   * Transmite el estado maestro completo del jugador local para forzar sincronización espejo en el oponente
   */
  broadcastFullState() {
    if (this.isOnlineMode()) {
      this.sendOnlineAction({
        type: 'MASTER_STATE',
        active: this.playerActive(),
        bench: this.playerBench(),
        hand: this.playerHand(),
        deck: this.playerDeck(),
        discard: this.playerDiscard(),
        lp: this.playerLp(),
        prizeCards: this.playerPrizeCards(),
        currentTurn: this.currentTurn(),
        currentPhase: this.currentPhase(),
        logs: this.gameLogs()
      });
    }
  }

  /**
   * Procesa acciones del oponente recibidas en tiempo real
   */
  handleIncomingOnlineAction(action: any) {
    console.log('📡 Acción online recibida:', action);
    
    switch (action.type) {
      case 'GUEST_CONNECTED':
        this.log(`🤝 ${action.username} se ha conectado a la sala.`);
        break;

      case 'MASTER_STATE':
        this.aiActive.set(action.active);
        this.aiBench.set(action.bench || []);
        this.aiHand.set(action.hand || []);
        this.aiDeck.set(action.deck || []);
        this.aiDiscard.set(action.discard || []);
        this.aiLp.set(action.lp);
        this.aiPrizeCards.set(action.prizeCards);
        
        // Sincronizar el turno del oponente (invertido)
        if (action.currentTurn === 'Player') {
          this.currentTurn.set('AI');
        } else if (action.currentTurn === 'AI') {
          this.currentTurn.set('Player');
        } else {
          this.currentTurn.set('None');
        }
        
        this.currentPhase.set(action.currentPhase);

        // Sincronizar logs de forma inteligente (evitar perder mensajes locales)
        if (action.logs && action.logs.length > this.gameLogs().length) {
          this.gameLogs.set(action.logs);
        }
        break;

      case 'PLACE_ACTIVE':
        this.aiActive.set(action.card);
        this.log(`🏟️ Tu oponente colocó a ${action.card.name} como Pokémon Activo.`);
        if (this.playerActive()) {
          this.startOnlineBattlePhase();
        }
        break;
        
      case 'PLACE_BENCH':
        this.aiBench.update(bench => [...bench, action.card]);
        this.log(`📥 Tu oponente colocó a ${action.card.name} en su Banca.`);
        break;
        
      case 'ATTACH_ENERGY':
        if (action.target === 'Active') {
          const card = this.aiActive();
          if (card) {
            card.attachedEnergy++;
            this.aiActive.set({ ...card });
            this.log(`🔋 Tu oponente asignó energía a su ${card.name} Activo.`);
            this.triggerEnergyAnim('AI');
          }
        } else if (action.target === 'Bench' && action.idx !== undefined) {
          this.aiBench.update(bench => {
            const card = bench[action.idx];
            if (card) {
              card.attachedEnergy++;
              this.log(`🔋 Tu oponente asignó energía a su ${card.name} en la Banca.`);
              this.triggerEnergyAnim('AI');
            }
            return [...bench];
          });
        }
        break;

      case 'DAMAGE_DEALT':
      case 'OPPONENT_ATTACK': {
        const damageAmount = action.damage;
        this.log(`⚔️ ¡${action.attackerName} te está atacando!`);
        
        if (action.target === 'Active') {
          const active = this.playerActive();
          if (active) {
            active.damageTaken += damageAmount;
            this.playerActive.set({ ...active });
            this.triggerDamageAnim('Player', damageAmount);
            this.log(`💥 ¡Impacto! Tu ${active.name} recibió ${damageAmount} DMG.`);
            
            setTimeout(() => {
              this.checkKO('Player');
              this.broadcastFullState();
            }, 600);
          }
        } else if (action.target === 'Bench' && action.idx !== undefined) {
          this.playerBench.update(bench => {
            const card = bench[action.idx];
            if (card) {
              card.damageTaken += damageAmount;
              this.triggerDamageAnim('Player', damageAmount);
              this.log(`💥 ¡Impacto! Tu ${card.name} en la Banca recibió ${damageAmount} DMG.`);
              
              setTimeout(() => {
                this.checkKO('Player');
                this.broadcastFullState();
              }, 600);
            }
            return [...bench];
          });
        }
        break;
      }

      case 'DIRECT_ATTACK':
        this.playerLp.update(lp => {
          const next = Math.max(0, lp - action.damage);
          this.log(`💥 ¡ATAQUE DIRECTO EN TU CONTRA! El oponente atacó tus LP directamente causando ${action.damage} DMG.`);
          this.triggerDamageAnimDirect('Player', action.damage);
          
          if (next === 0) {
            this.endGame('lost');
          }
          setTimeout(() => {
            this.broadcastFullState();
          }, 600);
          return next;
        });
        break;
        
      case 'CHANGE_PHASE':
        this.currentPhase.set(action.phase);
        this.log(`🔄 El oponente cambió a Fase ${action.phase}.`);
        break;
        
      case 'END_TURN':
        // El turno del oponente ha terminado. Ahora te toca a ti!
        this.currentTurn.set('Player');
        this.currentPhase.set('Principal');
        this.playerEnergyToAttach.set(1);
        this.hasAttachedEnergyThisTurn.set(false);
        this.log(`✨ ¡Es tu turno! Robas 1 Energía. Fase Principal activa.`);
        
        // Robamos carta de la baraja local
        const drawn = this.drawCardFromDeck('Player');
        if (drawn) {
          this.playerHand.update(hand => [...hand, drawn]);
          this.log(`📥 Robaste 1 carta de tu mazo.`);
        }
        this.broadcastFullState();
        break;
        
      case 'SURRENDER':
        this.log(`🏳️ El oponente se ha rendido. Duelo terminado.`);
        this.endGame('won');
        break;
    }
  }

  /**
   * Inicializa la fase de batalla en línea una vez ambos jugadores colocaron su activo
   */
  startOnlineBattlePhase() {
    this.gameState.set('battle');
    // El host va primero, el guest va segundo (espera su turno)
    this.currentTurn.set(this.isHost() ? 'Player' : 'AI');
    this.currentPhase.set('Principal');
    this.playerEnergyToAttach.set(1);
    this.hasAttachedEnergyThisTurn.set(false);
    this.log('⚔️ ¡Ambos duelistas están listos! ¡Que comience el Duelo de Neón 1v1!');
    this.broadcastFullState();
  }

  // Inicializar combate
  initializeBattle(customPlayerDeck?: PokemonCard[]) {
    this.isOnlineMode.set(false);
    if (this.roomChannel && !this.isOnlineMode()) {
      this.supabaseService.unsubscribe(this.roomChannel);
      this.roomChannel = null;
    }

    // Limpiar variables de batalla
    this.playerActive.set(null);
    this.aiActive.set(null);
    this.playerBench.set([]);
    this.aiBench.set([]);
    this.playerDiscard.set([]);
    this.aiDiscard.set([]);
    this.playerPrizeCards.set(3);
    this.aiPrizeCards.set(3);
    this.playerEnergyToAttach.set(1);
    this.hasAttachedEnergyThisTurn.set(false);
    this.gameLogs.set([]);
    this.playerAttacksThisTurn = {};
    this.playerAbilitiesUsedThisTurn = {};
    
    // Configurar LP iniciales según dificultad
    const diff = this.difficulty();
    if (diff === 'Difícil') {
      this.playerLp.set(3000); // El jugador inicia con menos vida
      this.aiLp.set(4500);     // La IA inicia con más vida
      this.log(`🔥 ¡MODO SUPERVIVENCIA! Iniciando duelo en dificultad DIFÍCIL. Tus LP: 3000, IA LP: 4500.`);
    } else {
      this.playerLp.set(4000);
      this.aiLp.set(4000);
      this.log(`🔮 Duelo Inicializado en dificultad ${diff.toUpperCase()}. Ambos inician con 4000 LP.`);
    }
    
    // Barajas
    let pDeck: PokemonCard[] = [];
    if (customPlayerDeck && customPlayerDeck.length === 12) {
      pDeck = customPlayerDeck.map(c => this.cardDb.cloneCard(c));
    } else {
      const all = this.cardDb.getAllCards();
      pDeck = this.getRandomSubarray(all, 12);
    }
    
    const allCards = this.cardDb.getAllCards();
    const aDeck = this.getRandomSubarray(allCards, 12);
    
    // Aplicar multiplicadores de Dificultad Variable a las estadísticas de la IA
    const aiCardsCloned = aDeck.map((card: PokemonCard) => {
      const cloned = this.cardDb.cloneCard(card);
      if (diff === 'Medio') {
        cloned.atk = Math.round(cloned.atk * 1.1);
        cloned.def = Math.round(cloned.def * 1.1);
      } else if (diff === 'Difícil') {
        cloned.atk = Math.round(cloned.atk * 1.25); // +25% de ATK
        cloned.def = Math.round(cloned.def * 1.25); // +25% de DEF
      }
      return cloned;
    });
    
    this.playerDeck.set(this.shuffle(pDeck));
    this.aiDeck.set(this.shuffle(aiCardsCloned));
    
    // Mano inicial de 5 cartas
    const pHand: PokemonCard[] = [];
    const aHand: PokemonCard[] = [];
    
    for (let i = 0; i < 5; i++) {
      const pCard = this.drawCardFromDeck('Player');
      if (pCard) pHand.push(pCard);
      const aCard = this.drawCardFromDeck('AI');
      if (aCard) aHand.push(aCard);
    }
    
    this.playerHand.set(pHand);
    this.aiHand.set(aHand);
    
    this.gameState.set('setup');
    this.currentTurn.set('None');
    this.currentPhase.set('Principal');
    this.log('👉 Coloca un Pokémon de tu mano en el Slot Activo para empezar la lucha.');
  }

  private drawCardFromDeck(who: 'Player' | 'AI'): PokemonCard | null {
    const deck = who === 'Player' ? this.playerDeck : this.aiDeck;
    const cards = deck();
    if (cards.length === 0) {
      this.log(`⚠️ ¡${who === 'Player' ? 'Tu baraja' : 'La baraja de la IA'} no tiene más cartas!`);
      return null;
    }
    const drawn = cards[0];
    deck.set(cards.slice(1));
    return drawn;
  }

  // Acción: Seleccionar Pokémon Activo (Setup)
  setPlayerActive(card: PokemonCard) {
    if (this.playerActive()) return;
    this.playerHand.update(hand => hand.filter(c => c.id !== card.id));
    this.playerActive.set(card);
    this.log(`✨ Colocaste a ${card.name} como Pokémon Activo.`);

    if (this.isOnlineMode()) {
      this.sendOnlineAction({ type: 'PLACE_ACTIVE', card });
      this.broadcastFullState();
      if (this.aiActive()) {
        this.startOnlineBattlePhase();
      }
    }
  }

  // Acción: Colocar en Banca
  addPlayerBench(card: PokemonCard) {
    if (this.playerBench().length >= 4) {
      this.log('⚠️ Banca llena (Máximo 4 slots).');
      return;
    }
    this.playerHand.update(hand => hand.filter(c => c.id !== card.id));
    this.playerBench.update(bench => [...bench, card]);
    this.log(`📥 Colocaste a ${card.name} en la Banca.`);

    if (this.isOnlineMode()) {
      this.sendOnlineAction({ type: 'PLACE_BENCH', card });
      this.broadcastFullState();
    }
  }

  // Iniciar combate
  startBattlePhase() {
    if (!this.playerActive()) {
      this.log('⚠️ ¡Elige un Pokémon Activo para saltar a la arena!');
      return;
    }

    // IA Setup Heurísticas (Elige su mejor carta de la mano)
    const aiHandCards = this.aiHand();
    if (aiHandCards.length > 0) {
      const sorted = [...aiHandCards].sort((a, b) => b.atk - a.atk);
      const active = sorted[0];
      this.aiHand.set(aiHandCards.filter(c => c.id !== active.id));
      this.aiActive.set(active);
      this.log(`🤖 IA colocó a ${active.name} (ATK: ${active.atk}, DEF: ${active.def}) como Pokémon Activo.`);
      
      const remainingHand = this.aiHand();
      const benchToPlace = remainingHand.slice(0, 3);
      this.aiBench.set(benchToPlace);
      this.aiHand.update(hand => hand.filter(c => !benchToPlace.some(b => b.id === c.id)));
      benchToPlace.forEach(b => this.log(`🤖 IA colocó a ${b.name} en la Banca.`));
    }

    this.gameState.set('battle');
    this.currentTurn.set('Player');
    this.currentPhase.set('Principal');
    this.playerEnergyToAttach.set(1);
    this.hasAttachedEnergyThisTurn.set(false);
    this.log('⚔️ ¡La batalla de neón comienza! Fase Principal activa.');
  }

  // Cambiar fase de turno
  changePhase(phase: 'Principal' | 'Ataque' | 'Final') {
    if (this.currentTurn() !== 'Player') return;
    this.currentPhase.set(phase);
    this.log(`🔄 Fase cambiada a **Fase ${phase}**.`);
    
    if (this.isOnlineMode()) {
      this.sendOnlineAction({ type: 'CHANGE_PHASE', phase });
      this.broadcastFullState();
    }

    if (phase === 'Final') {
      this.endPlayerTurn();
    }
  }

  // Asignar Energía
  attachEnergyToCard(cardId: string, destination: 'Active' | 'Bench', index?: number) {
    if (this.playerEnergyToAttach() <= 0 || this.hasAttachedEnergyThisTurn()) {
      this.log('⚠️ Ya has asignado energía este turno.');
      return;
    }

    if (destination === 'Active') {
      const active = this.playerActive();
      if (active && active.id === cardId) {
        active.attachedEnergy++;
        this.playerActive.set({ ...active });
        this.log(`🔋 Asignaste 1 Energía al Pokémon Activo ${active.name}.`);
        this.triggerEnergyAnim('Player');
      }
    } else if (destination === 'Bench' && index !== undefined) {
      const bench = [...this.playerBench()];
      const card = bench[index];
      if (card && card.id === cardId) {
        card.attachedEnergy++;
        this.playerBench.set(bench);
        this.log(`🔋 Asignaste 1 Energía a ${card.name} en la banca.`);
        this.triggerEnergyAnim('Player');
      }
    }

    this.playerEnergyToAttach.set(0);
    this.hasAttachedEnergyThisTurn.set(true);

    if (this.isOnlineMode()) {
      this.sendOnlineAction({
        type: 'ATTACH_ENERGY',
        target: destination,
        idx: index
      });
      this.broadcastFullState();
    }
  }

  // Habilidades Especiales (Fase Principal)
  activateSpecialAbility(cardId: string, location: 'Active' | 'Bench', index?: number) {
    if (this.currentPhase() !== 'Principal' || this.currentTurn() !== 'Player') {
      this.log('⚠️ Habilidades especiales solo en Fase Principal.');
      return;
    }

    let card: PokemonCard | null = null;
    if (location === 'Active') {
      card = this.playerActive();
    } else if (location === 'Bench' && index !== undefined) {
      card = this.playerBench()[index];
    }

    if (!card) return;
    
    if (this.playerAbilitiesUsedThisTurn[card.id]) {
      this.log(`⚠️ Habilidad de ${card.name} ya fue usada este turno (Máx: 1 por turno).`);
      return;
    }
    
    if (card.attachedEnergy < 1) {
      this.log(`⚠️ ${card.name} no tiene energía (🔋) acumulada para activar su habilidad.`);
      return;
    }

    card.attachedEnergy--;
    this.playerAbilitiesUsedThisTurn[card.id] = true;
    this.updateCardInSlot(card, location, index);

    this.log(`🔮 ¡Habilidad Especial activada por ${card.name}!`);

    switch (card.type) {
      case 'Fuego': {
        const target = this.aiActive();
        if (target) {
          target.damageTaken += 100;
          this.aiActive.set({ ...target });
          this.log(`🔥 ¡Llamarada Ígnea causó 100 de daño directo a ${target.name} de la IA!`);
          this.triggerDamageAnim('AI', 100);
          this.checkKO('AI');
        } else {
          this.aiLp.update(lp => {
            const next = Math.max(0, lp - 100);
            this.log(`🔥 ¡Ataque Ígneo directo a los LP de la IA por 100!`);
            this.triggerDamageAnimDirect('AI', 100);
            if (next === 0) this.endGame('won');
            return next;
          });
        }
        break;
      }
      case 'Agua': {
        const active = this.playerActive();
        if (active) {
          const actualHealed = Math.min(active.damageTaken, 120);
          active.damageTaken -= actualHealed;
          this.playerActive.set({ ...active });
          this.log(`💧 ¡Ola Curativa restauró ${actualHealed} PS a tu ${active.name}! (Curación limitada a 120 PS).`);
          this.triggerHealAnim('Player', actualHealed);
        }
        break;
      }
      case 'Planta': {
        const active = this.playerActive();
        if (active) {
          const healed = Math.min(active.damageTaken, 60);
          active.damageTaken -= healed;
          this.playerActive.set({ ...active });
          this.triggerHealAnim('Player', healed);
        }
        const bench = [...this.playerBench()];
        bench.forEach(c => {
          const healedBench = Math.min(c.damageTaken, 60);
          c.damageTaken -= healedBench;
        });
        this.playerBench.set(bench);
        this.log(`🌿 ¡Regeneración Forestal restauró 60 PS a todo tu tablero!`);
        break;
      }
      case 'Eléctrico': {
        card.hasDoubleAttack = true;
        this.updateCardInSlot(card, location, index);
        this.log(`⚡ ¡Doble Ataque habilitado para ${card.name}!`);
        break;
      }
      case 'Psíquico': {
        const drawn = this.drawCardFromDeck('Player');
        if (drawn) {
          this.playerHand.update(hand => [...hand, drawn]);
          this.log(`👁️ ¡Telepatía Psíquica! Robaste 1 carta adicional del mazo.`);
        }
        break;
      }
      case 'Lucha':
      case 'Incoloro': {
        card.hasShield = true;
        this.updateCardInSlot(card, location, index);
        this.log(`✊ ¡Fortificación! Escudo activado para absorber 50 de daño del siguiente golpe.`);
        break;
      }
    }

    if (this.isOnlineMode()) {
      this.broadcastFullState();
    }
  }

  private updateCardInSlot(card: PokemonCard, location: 'Active' | 'Bench', index?: number) {
    if (location === 'Active') {
      this.playerActive.set({ ...card });
    } else if (location === 'Bench' && index !== undefined) {
      const bench = [...this.playerBench()];
      bench[index] = { ...card };
      this.playerBench.set(bench);
    }
  }

  // Combate basado en Ataques Específicos (Yu-Gi-Oh + Pokémon TCG Hybrid)
  executeCombat(attackIndex: number, isBenchAttacker: boolean = false, targetIdx?: number) {
    if (this.currentPhase() !== 'Ataque' || this.currentTurn() !== 'Player') {
      this.log('⚠️ Solo puedes declarar ataques en la Fase de Ataque.');
      return;
    }

    const attacker = this.playerActive();
    const defender = this.aiActive();

    if (!attacker) return;

    const attack = attacker.attacks[attackIndex];
    if (!attack) return;

    const attackCount = this.playerAttacksThisTurn[attacker.id] || 0;
    const maxAttacks = attacker.hasDoubleAttack ? 2 : 1;
    if (attackCount >= maxAttacks) {
      this.log(`⚠️ ${attacker.name} ya agotó sus ataques este turno.`);
      return;
    }

    // --- REGLA: ATAQUE DIRECTO (Si la IA no tiene cartas en campo) ---
    const aiBoardEmpty = !this.aiActive() && this.aiBench().length === 0;
    if (aiBoardEmpty) {
      this.aiLp.update(lp => {
        const next = Math.max(0, lp - attack.damage);
        this.log(`💥 ¡ATAQUE DIRECTO! Tu ${attacker.name} usó ${attack.name} causando ${attack.damage} de daño a los LP de la IA!`);
        this.triggerDamageAnimDirect('AI', attack.damage);
        
        this.playerAttacksThisTurn[attacker.id] = attackCount + 1;

        if (this.isOnlineMode()) {
          this.sendOnlineAction({
            type: 'DAMAGE_DEALT',
            target: 'LP',
            damage: attack.damage,
            attackerName: attacker.name
          });
          this.broadcastFullState();
        }

        if (next === 0) {
          this.endGame('won');
        }
        return next;
      });
      return;
    }

    if (!defender) {
      this.autoPromoteAiActive();
      return;
    }

    // --- CÁLCULO DE ATAQUE: DAÑO DIRECTO A LA CARTA ---
    let baseDamage = attack.damage;
    this.log(`⚔️ Tu ${attacker.name} usa ${attack.name} contra ${defender.name}.`);
    
    // Habilidad especial: double-damage-if-hurt
    if (attack.effectType === 'double-damage-if-hurt' && attacker.damageTaken > 0) {
      baseDamage *= 2;
      this.log(`💪 ¡Furia Mental! Al estar dañado, el ataque de ${attacker.name} inflige el doble: ${baseDamage} DMG.`);
    }

    // Debilidad (x2 daño)
    if (defender.weakness && defender.weakness.type === attacker.type) {
      baseDamage *= defender.weakness.multiplier;
      this.log(`🔥 ¡Debilidad! El tipo ${attacker.type} inflige daño duplicado (${baseDamage} DMG).`);
    }

    // Resistencia
    if (defender.resistance && defender.resistance.type === attacker.type) {
      baseDamage = Math.max(0, baseDamage - defender.resistance.value);
      this.log(`🛡️ ¡Resistencia! El daño se redujo en ${defender.resistance.value} (${baseDamage} DMG).`);
    }

    // Escudo temporal (habilidad de Lucha / Incoloro)
    if (defender.hasShield) {
      baseDamage = Math.max(0, baseDamage - 50);
      defender.hasShield = false;
      this.aiActive.set({ ...defender });
      this.log(`🛡️ Escudo de ${defender.name} absorbió 50 de daño (Quedan: ${baseDamage} DMG).`);
    }

    this.playerAttacksThisTurn[attacker.id] = attackCount + 1;

    // Aplicar daño al defensor
    if (baseDamage > 0) {
      defender.damageTaken += baseDamage;
      this.aiActive.set({ ...defender });
      this.log(`💥 ¡Impacto! ${defender.name} recibió ${baseDamage} de daño.`);
      this.triggerDamageAnim('AI', baseDamage);
    } else {
      this.log(`🛡️ El ataque de ${attacker.name} fue completamente mitigado por la defensa de ${defender.name}.`);
    }

    // Aplicar efectos secundarios en el atacante
    let healVal = 0;
    if (attack.effectType === 'recoil' && attack.effectValue) {
      attacker.damageTaken += attack.effectValue;
      this.playerActive.set({ ...attacker });
      this.log(`💥 ¡Retroceso! Tu ${attacker.name} sufrió ${attack.effectValue} de daño a sí mismo.`);
      this.triggerDamageAnim('Player', attack.effectValue);
    }

    if (attack.effectType === 'heal' && attack.effectValue) {
      healVal = Math.min(attacker.damageTaken, attack.effectValue);
      attacker.damageTaken -= healVal;
      this.playerActive.set({ ...attacker });
      this.log(`💧 ¡Curación! Tu ${attacker.name} se curó ${healVal} PS.`);
      this.triggerHealAnim('Player', healVal);
    }

    if (this.isOnlineMode()) {
      this.sendOnlineAction({
        type: 'DAMAGE_DEALT',
        target: 'Active',
        damage: baseDamage,
        attackerName: attacker.name
      });
      this.broadcastFullState();
    }

    setTimeout(() => {
      this.checkKO('AI');
      this.checkKO('Player');
    }, 600);
  }

  // Fin de turno del jugador
  endPlayerTurn() {
    this.currentTurn.set('AI');
    this.playerAttacksThisTurn = {};
    this.playerAbilitiesUsedThisTurn = {};
    
    if (this.isOnlineMode()) {
      this.log('⌛ Esperando la jugada de tu Oponente...');
      this.sendOnlineAction({ type: 'END_TURN' });
      this.broadcastFullState();
      return;
    }

    this.log('🤖 Turno de la IA iniciado...');
    setTimeout(() => {
      this.runAiTurn();
    }, 1500);
  }

  // Comprobación de KO
  checkKO(who: 'Player' | 'AI') {
    const activeSlot = who === 'Player' ? this.playerActive : this.aiActive;
    const discardSlot = who === 'Player' ? this.playerDiscard : this.aiDiscard;
    const opponentPrize = who === 'Player' ? this.aiPrizeCards : this.playerPrizeCards;
    
    const card = activeSlot();
    if (card && card.damageTaken >= card.hp) {
      this.log(`💀 ¡${card.name} fue destruido!`);
      discardSlot.update(discard => [...discard, card]);
      activeSlot.set(null);
      
      opponentPrize.update(prizes => {
        const next = Math.max(0, prizes - 1);
        if (next === 0) this.endGame(who === 'Player' ? 'lost' : 'won');
        return next;
      });

      if (this.gameState() === 'battle') {
        if (who === 'AI') {
          this.autoPromoteAiActive();
        } else {
          const bench = this.playerBench();
          if (bench.length === 0) {
            this.log('⚠️ ¡Tu banca está vacía! Tus LP están desprotegidos contra ataques directos.');
          }
        }
      }
    }

    const benchSlot = who === 'Player' ? this.playerBench : this.aiBench;
    const bCards = [...benchSlot()];
    bCards.forEach((c, idx) => {
      if (c.damageTaken >= c.hp) {
        this.log(`💀 ¡${c.name} en la banca fue destruido!`);
        discardSlot.update(discard => [...discard, c]);
        benchSlot.set(bCards.filter((_, i) => i !== idx));
        
        opponentPrize.update(prizes => {
          const next = Math.max(0, prizes - 1);
          if (next === 0) this.endGame(who === 'Player' ? 'lost' : 'won');
          return next;
        });
      }
    });
  }

  promotePlayerBenchToActive(index: number) {
    if (this.playerActive()) return;
    
    const bench = [...this.playerBench()];
    const card = bench[index];
    if (card) {
      this.playerBench.set(bench.filter((_, idx) => idx !== index));
      this.playerActive.set(card);
      this.log(`⚔️ Promocionaste a ${card.name} al Frente de Batalla.`);

      if (this.isOnlineMode()) {
        this.broadcastFullState();
      }
    }
  }

  autoPromoteAiActive() {
    const bench = [...this.aiBench()];
    if (bench.length > 0) {
      const sorted = [...bench].sort((a, b) => b.atk - a.atk);
      const promoted = sorted[0];
      this.aiBench.set(bench.filter(c => c.id !== promoted.id));
      this.aiActive.set(promoted);
      this.log(`🤖 IA promocionó a ${promoted.name} al Frente de Batalla.`);
    }
  }

  runAiTurn() {
    if (this.gameState() !== 'battle' || this.currentTurn() !== 'AI') return;

    const diff = this.difficulty();

    // 1. FASE DE ROBO
    this.currentPhase.set('Robo');
    const drawn = this.drawCardFromDeck('AI');
    if (drawn) {
      this.aiHand.update(hand => [...hand, drawn]);
      this.log(`🤖 IA robó 1 carta.`);
    }

    setTimeout(() => {
      // 2. FASE PRINCIPAL
      this.currentPhase.set('Principal');
      
      const active = this.aiActive();
      if (active) {
        active.attachedEnergy++;
        this.aiActive.set({ ...active });
        this.log(`🤖 IA asignó 1 Energía a su Pokémon Activo ${active.name}.`);
        this.triggerEnergyAnim('AI');
        
        // Habilidades (IA balanceada)
        if (active.attachedEnergy >= 1) {
          active.attachedEnergy--;
          this.aiActive.set({ ...active });
          
          if (active.type === 'Fuego') {
            // IA en dificultad DIFÍCIL: Lanza fuego directo al jugador si sus LP son bajos
            if (diff === 'Difícil' && this.playerLp() < 800) {
              this.playerLp.update(lp => {
                const next = Math.max(0, lp - 100);
                this.log(`🔥 ¡IA usó Habilidad Fuego directo a tus LP para buscar el KO!`);
                this.triggerDamageAnimDirect('Player', 100);
                if (next === 0) this.endGame('lost');
                return next;
              });
            } else {
              const playerTarget = this.playerActive();
              if (playerTarget) {
                playerTarget.damageTaken += 100;
                this.playerActive.set({ ...playerTarget });
                this.log(`🤖 IA usó Habilidad Fuego: 100 daño a ${playerTarget.name}.`);
                this.triggerDamageAnim('Player', 100);
                this.checkKO('Player');
              }
            }
          } else if (active.type === 'Agua') {
            // Limitar curación a 120 PS
            const healVal = Math.min(active.damageTaken, 120);
            active.damageTaken -= healVal;
            this.aiActive.set({ ...active });
            this.log(`🤖 IA usó Habilidad Agua: Curó ${healVal} PS a ${active.name}.`);
            this.triggerHealAnim('AI', healVal);
          }
        }
      }

      // Invocar banca
      const hand = [...this.aiHand()];
      if (this.aiBench().length < 4 && hand.length > 0) {
        const sortedHand = [...hand].sort((a, b) => b.atk - a.atk);
        const toBench = sortedHand[0];
        this.aiHand.set(hand.filter(h => h.id !== toBench.id));
        this.aiBench.update(bench => [...bench, toBench]);
        this.log(`🤖 IA invocó a ${toBench.name} en la Banca.`);
      }

      setTimeout(() => {
        // 3. FASE DE ATAQUE
        this.currentPhase.set('Ataque');
        
        const aiAttacker = this.aiActive();
        
        if (!aiAttacker) {
          this.endAiTurn();
          return;
        }

        // Seleccionar el mejor ataque disponible (el de mayor daño)
        const selectedAttack = aiAttacker.attacks.length > 0 
          ? [...aiAttacker.attacks].sort((a, b) => b.damage - a.damage)[0] 
          : aiAttacker.attacks[0];

        // Ataque directo si no hay defensa
        const playerFieldEmpty = !this.playerActive() && this.playerBench().length === 0;
        if (playerFieldEmpty) {
          this.playerLp.update(lp => {
            const next = Math.max(0, lp - selectedAttack.damage);
            this.log(`🤖 ¡ATAQUE DIRECTO DE LA IA! Su ${aiAttacker.name} usó ${selectedAttack.name} y causó ${selectedAttack.damage} de daño a tus LP.`);
            this.triggerDamageAnimDirect('Player', selectedAttack.damage);

            if (next === 0) this.endGame('lost');
            return next;
          });
          
          setTimeout(() => this.endAiTurn(), 1000);
          return;
        }

        // IA Inteligente en dificultad DIFÍCIL: Busca atacar al Pokémon activo o de banca con menor salud para forzar el KO
        let playerDefender = this.playerActive();
        
        if (diff === 'Difícil' && this.playerBench().length > 0) {
          const allPlayerCards = [this.playerActive(), ...this.playerBench()].filter((c): c is PokemonCard => !!c);
          // Ordenar por PS restantes de menor a mayor
          const sortedByLife = allPlayerCards.sort((a, b) => (a.hp - a.damageTaken) - (b.hp - b.damageTaken));
          const weakest = sortedByLife[0];
          
          if (weakest.id !== this.playerActive()?.id) {
            playerDefender = weakest;
            this.log(`🤖 IA (Agresiva) enfoca su ataque contra el Pokémon benched débil: ${weakest.name}!`);
          }
        }

        if (playerDefender) {
          let baseDamage = selectedAttack.damage;
          this.log(`🤖 IA usa ${selectedAttack.name} (daño base: ${baseDamage}) contra tu ${playerDefender.name}.`);

          // Habilidad especial: double-damage-if-hurt
          if (selectedAttack.effectType === 'double-damage-if-hurt' && aiAttacker.damageTaken > 0) {
            baseDamage *= 2;
            this.log(`🤖 💪 ¡Furia Mental de la IA! Al estar herido, inflige el doble: ${baseDamage} DMG.`);
          }

          // Debilidad (x2 daño)
          if (playerDefender.weakness && playerDefender.weakness.type === aiAttacker.type) {
            baseDamage *= playerDefender.weakness.multiplier;
            this.log(`🔥 ¡Debilidad de tu Pokémon! El tipo ${aiAttacker.type} de la IA inflige daño duplicado (${baseDamage} DMG).`);
          }

          // Resistencia
          if (playerDefender.resistance && playerDefender.resistance.type === aiAttacker.type) {
            baseDamage = Math.max(0, baseDamage - playerDefender.resistance.value);
            this.log(`🛡️ ¡Resistencia! Redujiste el daño en ${playerDefender.resistance.value} (${baseDamage} DMG).`);
          }

          // Escudo del jugador
          if (playerDefender.hasShield) {
            baseDamage = Math.max(0, baseDamage - 50);
            playerDefender.hasShield = false;
            
            // Actualizar ranura
            if (playerDefender.id === this.playerActive()?.id) {
              this.playerActive.set({ ...playerDefender });
            } else {
              const idx = this.playerBench().findIndex(c => c.id === playerDefender!.id);
              if (idx > -1) {
                const bench = [...this.playerBench()];
                bench[idx] = { ...playerDefender };
                this.playerBench.set(bench);
              }
            }
            this.log(`🛡️ Tu escudo absorbió 50 de daño de la IA (Quedan: ${baseDamage} DMG).`);
          }

          if (baseDamage > 0) {
            playerDefender.damageTaken += baseDamage;
            
            // Actualizar ranura correspondiente
            if (playerDefender.id === this.playerActive()?.id) {
              this.playerActive.set({ ...playerDefender });
            } else {
              const idx = this.playerBench().findIndex(c => c.id === playerDefender!.id);
              if (idx > -1) {
                const bench = [...this.playerBench()];
                bench[idx] = { ...playerDefender };
                this.playerBench.set(bench);
              }
            }
            
            this.log(`💥 ¡Impacto de la IA! Su ${aiAttacker.name} causó ${baseDamage} de daño a tu ${playerDefender.name}.`);
            this.triggerDamageAnim('Player', baseDamage);
          } else {
            this.log(`🛡️ ¡Defensa perfecta! Evitaste todo el daño del ataque de la IA.`);
          }

          // Aplicar efectos secundarios a la IA
          if (selectedAttack.effectType === 'recoil' && selectedAttack.effectValue) {
            aiAttacker.damageTaken += selectedAttack.effectValue;
            this.aiActive.set({ ...aiAttacker });
            this.log(`💥 ¡Retroceso de la IA! Su ${aiAttacker.name} sufrió ${selectedAttack.effectValue} de daño.`);
            this.triggerDamageAnim('AI', selectedAttack.effectValue);
          }

          if (selectedAttack.effectType === 'heal' && selectedAttack.effectValue) {
            const healVal = Math.min(aiAttacker.damageTaken, selectedAttack.effectValue);
            aiAttacker.damageTaken -= healVal;
            this.aiActive.set({ ...aiAttacker });
            this.log(`💧 ¡Curación de la IA! Su ${aiAttacker.name} se curó ${healVal} PS.`);
            this.triggerHealAnim('AI', healVal);
          }

          setTimeout(() => {
            this.checkKO('Player');
            this.checkKO('AI');
            this.endAiTurn();
          }, 800);
        } else {
          this.endAiTurn();
        }

      }, 1200);

    }, 1200);
  }

  // MENSAJES DE AYUDA DUAL CONTEXTUAL (Tutorial en tiempo real)
  getHelperMessage(): string {
    const gameState = this.gameState();
    const turn = this.currentTurn();
    const phase = this.currentPhase();
    
    if (gameState === 'setup') {
      return '💡 Consejo de Duelo: Coloca tu Pokémon con más HP o DEF en el "Slot Activo" para resistir los primeros ataques enemigos, e invoca atacantes en la Banca.';
    }
    
    if (gameState === 'battle') {
      if (turn === 'Player') {
        switch (phase) {
          case 'Robo':
            return '💡 Fase de Robo: Has obtenido 1 carta de tu baraja de forma automática.';
          case 'Principal':
            return '💡 Fase Principal: Asigna energía (🔋), invoca Pokémon a tu banca o ¡usa "Habilidades" elementales de tus cartas cargadas con energía!';
          case 'Ataque':
            return '💡 Fase de Ataque: Elige tu Pokémon y ataca. ¡Compara tu ATK contra la DEF del rival! Si el enemigo no tiene Pokémon, ¡haz clic para atacar DIRECTO a sus LP!';
          case 'Final':
            return '💡 Fase Final: Estás cerrando tu turno actual para ceder el control del Estadio a la IA.';
        }
      } else {
        return '🤖 Turno de la IA: La computadora está planeando sus invocaciones, cargas de energía y declaraciones de combate. ¡Vigila tus LP!';
      }
    }
    
    return '';
  }

  // --- MÉTODOS AUXILIARES Y DE ANIMACIÓN ---

  private getRandomSubarray<T>(arr: T[], n: number): T[] {
    const shuffled = [...arr].sort(() => 0.5 - Math.random());
    return shuffled.slice(0, n);
  }

  private shuffle<T>(arr: T[]): T[] {
    return [...arr].sort(() => 0.5 - Math.random());
  }

  private triggerEnergyAnim(who: 'Player' | 'AI') {
    this.log(`✨ [Animación] Se canalizó energía para ${who === 'Player' ? 'tu Pokémon' : 'el Pokémon de la IA'}.`);
  }

  private triggerDamageAnim(who: 'Player' | 'AI', amount: number) {
    this.activeDamageText.set({ target: who, value: `-${amount}` });
    this.isShaking.set(who);
    setTimeout(() => {
      this.activeDamageText.set(null);
      this.isShaking.set(null);
    }, 1200);
  }

  private triggerDamageAnimDirect(who: 'Player' | 'AI', amount: number) {
    const target = who === 'Player' ? 'PlayerLP' : 'AILP';
    this.activeDamageText.set({ target, value: `-${amount} LP` });
    this.isShaking.set(who);
    setTimeout(() => {
      this.activeDamageText.set(null);
      this.isShaking.set(null);
    }, 1200);
  }

  private triggerHealAnim(who: 'Player' | 'AI', amount: number) {
    this.activeHealText.set({ target: who, value: `+${amount}` });
    setTimeout(() => {
      this.activeHealText.set(null);
    }, 1200);
  }

  private endGame(outcome: 'won' | 'lost') {
    this.gameState.set(outcome);
    this.currentTurn.set('None');
    this.recordMatchOutcome(outcome);
    if (outcome === 'won') {
      this.log('🏆 ¡VICTORIA EXCELENTE! Has ganado el duelo y reclamado tus premios.');
    } else {
      this.log('💀 DERROTA. Tus LP llegaron a 0. Entrena tu mazo y vuelve a intentarlo.');
    }
  }

  private endAiTurn() {
    if (this.gameState() !== 'battle') return;
    this.currentTurn.set('Player');
    this.currentPhase.set('Robo');
    this.playerEnergyToAttach.set(1);
    this.hasAttachedEnergyThisTurn.set(false);
    
    this.log('🔄 ¡Tu turno ha comenzado! Fase de Robo activa.');
    
    // Robar carta al inicio del turno del jugador
    const drawn = this.drawCardFromDeck('Player');
    if (drawn) {
      this.playerHand.update(hand => [...hand, drawn]);
      this.log(`📥 Robaste 1 carta de tu mazo.`);
    }
    
    // Cambiar fase automáticamente a Principal después de 1.2 segundos
    setTimeout(() => {
      if (this.currentPhase() === 'Robo') {
        this.currentPhase.set('Principal');
        this.log('🔄 Fase cambiada a Fase Principal. ¡Haz tus movimientos!');
      }
    }, 1200);
  }
}

