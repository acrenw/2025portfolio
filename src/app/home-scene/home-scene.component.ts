import { Component, OnInit, OnDestroy, ViewChild, ElementRef, HostListener } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { GameStateService } from '../services/game-state.service';
import { BgmService } from '../services/bgm.service';

interface Viewport {
  scale: number;
  offsetX: number;
  offsetY: number;
  renderW: number;
  renderH: number;
}

interface WorldObject {
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

@Component({
  selector: 'app-home-scene',
  imports: [CommonModule],
  templateUrl: './home-scene.component.html',
  styleUrl: './home-scene.component.scss'
})
export class HomeSceneComponent implements OnInit, OnDestroy {
  @ViewChild('gameCanvas', { static: true }) gameCanvas!: ElementRef<HTMLCanvasElement>;
  
  private canvas!: HTMLCanvasElement;
  private ctx!: CanvasRenderingContext2D;
  private animationId!: number;
  
  // world dimensions for scaling
  private readonly WORLD_WIDTH = 1280;
  private readonly WORLD_HEIGHT = 720;
  private readonly INTERACTION_RANGE = 250;
  
  // viewport stuff, handles scaling and positioning
  private viewport: Viewport = { scale: 1, offsetX: 0, offsetY: 0, renderW: 0, renderH: 0 };
  
  // game state variables
  private bgImageSrc = 'assets/images/home-bg.PNG';
  private playerImageSrc = 'assets/images/player-front-up.PNG';
  private bgIntervalId: any;
  private playerIntervalId: any;
  
  // player state
  private playerX = this.WORLD_WIDTH / 2;
  private playerY = this.WORLD_HEIGHT / 2;
  private playerSpeed = 10;
  private playerWidth = 90;
  private playerHeight = 120;
  private playerFacing: 'up' | 'down' | 'left' | 'right' = 'down';
  
  // collision with wall
  private horizonLine = 250;
  
  // collision boundaries
  private collisionObjects: WorldObject[] = [
    { name: 'easel', x: 40, y: 150, width: 95, height: 80 },
    { name: 'desk', x: 170, y: 194, width: 190, height: 30 },
    { name: 'chair', x: 230, y: 225, width: 85, height: 50 },
    { name: 'guitar', x: 391, y: 151, width: 88, height: 80 },
    { name: 'bookshelf', x: 495, y: 142, width: 149, height: 110 },
    { name: 'bed', x: 705, y: 165, width: 128, height: 110 },
    { name: 'bedside-table', x: 865, y: 200, width: 110, height: 25 },
    { name: 'piano', x: 647, y: 430, width: 253, height: 120 }
  ];

  // interactable object boundaries and routes
  private interactableObjects = [
    { name: 'easel', x: 40, y: 150, width: 95, height: 140, page: 'easel' },
    { name: 'dance-mat', x: 150, y: 430, width: 142, height: 170, page: 'dance-mat' },
    { name: 'pc', x: 170, y: 120, width: 190, height: 200, page: 'pc' },
    { name: 'guitar', x: 391, y: 151, width: 88, height: 160, page: 'guitar' },
    { name: 'bookshelf', x: 495, y: 142, width: 149, height: 200, page: 'bookshelf' },
    { name: 'camera', x: 880, y: 200, width: 60, height: 40, page: 'camera' },
    { name: 'piano', x: 647, y: 430, width: 253, height: 120, page: 'piano' },
    { name: 'awards', x: 700, y: 30, width: 140, height: 330, page: 'awards' },
    { name: 'speech-bubble', x: 0, y: 0, width: 0, height: 0, page: 'speech-bubble' } // Dynamic position
  ];

  // keyboard tracking
  private keys: { [key: string]: boolean } = {};

  // debug grid toggle
  public showDebugGrid = false;

  // controls widget state
  public controlsMinimized = false;

  // named event handler references so they can be removed on destroy
  private keydownHandler = (event: KeyboardEvent) => {
    this.keys[event.key.toLowerCase()] = true;
    if (event.key.toLowerCase() === 'z') this.handleInteraction();
    if (event.key.toLowerCase() === 'x') this.handleExit();
    if (event.key.toLowerCase() === 'g') this.showDebugGrid = !this.showDebugGrid; // TODO: uncomment for debug
  };

  private keyupHandler = (event: KeyboardEvent) => {
    this.keys[event.key.toLowerCase()] = false;
  };

  // images
  private bgImage!: HTMLImageElement;
  private bgGlowImage!: HTMLImageElement;
  private playerImage!: HTMLImageElement;
  private playerSprites: { [key: string]: HTMLImageElement } = {};
  private speechBubbleImage!: HTMLImageElement;
  private profileImage!: HTMLImageElement;
  private imagesLoaded = 0;
  private totalImages = 12;
  private imagesReady = false;
  
  // popup text things
  public showPopup = false;
  public popupText = `
Hi! I'm Cera. I'm a ***Computer Engineering*** student at the ***University of Waterloo*** actively looking for jobs. Learn about me by clicking on any glowing object, or interacting with them using 'z' and using 'x' to exit! 

You can contact me at:
c252wang@uwaterloo.ca | +1 226-698-7985

P.S. You can find more technical details on my computer.`;

  constructor(private router: Router, private gameStateService: GameStateService, private bgm: BgmService) {}

  ngOnInit() {
    this.bgm.play('assets/bgm/game-base.mp3');
    if (typeof window !== 'undefined') {
      this.initializeCanvas();
      this.loadImages();
      this.setupEventListeners();
      this.startAnimations();

      // restore state from service
      this.restoreGameState();
    }
  }

  ngOnDestroy() {
    if (this.bgIntervalId) {
      clearInterval(this.bgIntervalId);
    }
    if (this.playerIntervalId) {
      clearInterval(this.playerIntervalId);
    }
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
    }
    document.removeEventListener('keydown', this.keydownHandler);
    document.removeEventListener('keyup', this.keyupHandler);
  }

  @HostListener('window:resize')
  onResize() {
    this.updateViewport();
  }

  private initializeCanvas() {
    this.canvas = this.gameCanvas.nativeElement;
    this.ctx = this.canvas.getContext('2d')!;
    this.updateViewport();
  }

  private loadImages() {
    // load bg normal
    this.bgImage = new Image();
    this.bgImage.onload = () => this.onImageLoad();
    this.bgImage.onerror = () => {
      console.error('Failed to load background image');
      this.onImageLoad();
    };
    this.bgImage.src = 'assets/images/home-bg.PNG';
    
    // load bg glow
    this.bgGlowImage = new Image();
    this.bgGlowImage.onload = () => this.onImageLoad();
    this.bgGlowImage.onerror = () => {
      console.error('Failed to load background glow image');
      this.onImageLoad();
    };
    this.bgGlowImage.src = 'assets/images/home-bg-glow.png';
    
    // preload all player sprites
    const spritePaths = [
      'assets/images/player-front-up.PNG',
      'assets/images/player-front-down.PNG',
      'assets/images/player-back-up.PNG',
      'assets/images/player-back-down.PNG',
      'assets/images/player-left-up.PNG',
      'assets/images/player-left-down.PNG',
      'assets/images/player-right-up.PNG',
      'assets/images/player-right-down.PNG',
    ];
    for (const path of spritePaths) {
      const img = new Image();
      img.onload = () => this.onImageLoad();
      img.onerror = () => this.onImageLoad();
      img.src = path;
      this.playerSprites[path] = img;
    }
    this.playerImage = this.playerSprites[this.playerImageSrc];

    // load speech bubble
    this.speechBubbleImage = new Image();
    this.speechBubbleImage.onload = () => this.onImageLoad();
    this.speechBubbleImage.onerror = () => {
      console.error('Failed to load speech bubble image');
      this.onImageLoad();
    };
    this.speechBubbleImage.src = 'assets/images/speech-bubble.png';
    
    // load profile image
    this.profileImage = new Image();
    this.profileImage.onload = () => this.onImageLoad();
    this.profileImage.onerror = () => {
      console.error('Failed to load profile image');
      this.onImageLoad();
    };
    this.profileImage.src = 'assets/images/player-profile.PNG';
  }

  private onImageLoad() {
    this.imagesLoaded++;
    if (this.imagesLoaded === this.totalImages) {
      this.imagesReady = true;
      this.startGameLoop();
    }
  }

  private setupEventListeners() {
    document.addEventListener('keydown', this.keydownHandler);
    document.addEventListener('keyup', this.keyupHandler);

    // mouse click listener
    this.canvas.addEventListener('click', (event) => {
      this.handleCanvasClick(event);
    });
  }

  private startAnimations() {
    // bg blink animation
    this.bgIntervalId = setInterval(() => {
      this.toggleBackground();
    }, 200);
    
    // player idle animation
    this.playerIntervalId = setInterval(() => {
      this.togglePlayer();
    }, 300);
  }

  private startGameLoop() {
    this.gameLoop();
  }

  private gameLoop() {
    this.update();
    this.draw();
    this.animationId = requestAnimationFrame(() => this.gameLoop());
  }

  private update() {
    this.handlePlayerMovement();
  }

  private handlePlayerMovement() {
    const oldX = this.playerX;
    const oldY = this.playerY;

    // movement controls, wasd or arrow keys
    if (this.keys['w'] || this.keys['arrowup']) {
      this.playerY -= this.playerSpeed;
      this.playerImage = this.playerSprites['assets/images/player-back-up.PNG'];
      this.playerFacing = 'up';
    }
    if (this.keys['s'] || this.keys['arrowdown']) {
      this.playerY += this.playerSpeed;
      this.playerImage = this.playerSprites['assets/images/player-front-up.PNG'];
      this.playerFacing = 'down';
    }
    if (this.keys['a'] || this.keys['arrowleft']) {
      this.playerX -= this.playerSpeed;
      this.playerImage = this.playerSprites['assets/images/player-left-up.PNG'];
      this.playerFacing = 'left';
    }
    if (this.keys['d'] || this.keys['arrowright']) {
      this.playerX += this.playerSpeed;
      this.playerImage = this.playerSprites['assets/images/player-right-up.PNG'];
      this.playerFacing = 'right';
    }

    // check for collisions, if yes revert
    if (this.checkCollisions()) {
      this.playerX = oldX;
      this.playerY = oldY;
    }

    // keep player inside the background area (80% of world, centered)
    const bgScale = 0.8;
    const bgWorldWidth = this.WORLD_WIDTH * bgScale; // 1024
    const bgWorldHeight = this.WORLD_HEIGHT * bgScale; // 576
    const bgWorldX = (this.WORLD_WIDTH - bgWorldWidth) / 2; // 128
    const bgWorldY = (this.WORLD_HEIGHT - bgWorldHeight) / 2; // 72
    
    // make sure player stays in the background area
    // background is from x=128 to x=1152, y=72 to y=648
    this.playerX = Math.max(bgWorldX, Math.min(this.playerX, bgWorldX + bgWorldWidth - this.playerWidth));
    this.playerY = Math.max(bgWorldY, Math.min(this.playerY, bgWorldY + bgWorldHeight - this.playerHeight));
    
    // save game state after movement
    this.saveGameState();
  }

  private checkCollisions(): boolean {
    // scale
    const bgScale = 0.8;
    const bgWorldWidth = this.WORLD_WIDTH * bgScale; // 1024
    const bgWorldHeight = this.WORLD_HEIGHT * bgScale; // 576
    const bgWorldX = (this.WORLD_WIDTH - bgWorldWidth) / 2; // 128
    const bgWorldY = (this.WORLD_HEIGHT - bgWorldHeight) / 2; // 72
    
    const scaledHorizonLine = (this.horizonLine - bgWorldY) / bgScale;
    if (this.playerY < this.horizonLine) {
      return true;
    }

    // convert collision objects to world coords
    for (const obj of this.collisionObjects) {
      // convert object from background coords (1024x576) to world coords (1280x720)
      const objWorldX = bgWorldX + obj.x;
      const objWorldY = bgWorldY + obj.y;
      const objWorldWidth = obj.width;
      const objWorldHeight = obj.height;
      
      const isColliding = this.isColliding(this.playerX, this.playerY, this.playerWidth, this.playerHeight, 
                          objWorldX, objWorldY, objWorldWidth, objWorldHeight);
      
      if (isColliding) {
        return true;
      }
    }

    return false;
  }

  private isColliding(x1: number, y1: number, w1: number, h1: number,
                     x2: number, y2: number, w2: number, h2: number): boolean {
    return x1 < x2 + w2 && x1 + w1 > x2 && y1 < y2 + h2 && y1 + h1 > y2;
  }

  private toggleBackground() {
    this.bgImageSrc = this.bgImageSrc === 'assets/images/home-bg.PNG' 
      ? 'assets/images/home-bg-glow.png' 
      : 'assets/images/home-bg.PNG';
    this.bgImage.src = this.bgImageSrc;
  }

  private togglePlayer() {
    const src = this.playerImage.src;
    if (src.includes('front-up')) {
      this.playerImage = this.playerSprites['assets/images/player-front-down.PNG'];
    } else if (src.includes('front-down')) {
      this.playerImage = this.playerSprites['assets/images/player-front-up.PNG'];
    } else if (src.includes('back-up')) {
      this.playerImage = this.playerSprites['assets/images/player-back-down.PNG'];
    } else if (src.includes('back-down')) {
      this.playerImage = this.playerSprites['assets/images/player-back-up.PNG'];
    } else if (src.includes('left-up')) {
      this.playerImage = this.playerSprites['assets/images/player-left-down.PNG'];
    } else if (src.includes('left-down')) {
      this.playerImage = this.playerSprites['assets/images/player-left-up.PNG'];
    } else if (src.includes('right-up')) {
      this.playerImage = this.playerSprites['assets/images/player-right-down.PNG'];
    } else if (src.includes('right-down')) {
      this.playerImage = this.playerSprites['assets/images/player-right-up.PNG'];
    }
  }

  private updateViewport() {
    const containerW = window.innerWidth;
    const containerH = window.innerHeight;
    
    this.viewport = this.computeViewport(containerW, containerH);
    
    // make canvas the right size
    this.canvas.width = containerW;
    this.canvas.height = containerH;
  }

  private computeViewport(containerW: number, containerH: number): Viewport {
    const scale = Math.min(containerW / this.WORLD_WIDTH, containerH / this.WORLD_HEIGHT);
    const renderW = this.WORLD_WIDTH * scale;
    const renderH = this.WORLD_HEIGHT * scale;
    const offsetX = (containerW - renderW) / 2;
    const offsetY = (containerH - renderH) / 2;
    
    return { scale, offsetX, offsetY, renderW, renderH };
  }

  private worldToScreen(worldX: number, worldY: number): { x: number, y: number } {
    return {
      x: this.viewport.offsetX + worldX * this.viewport.scale,
      y: this.viewport.offsetY + worldY * this.viewport.scale
    };
  }

  private screenToWorld(screenX: number, screenY: number): { x: number, y: number } {
    return {
      x: (screenX - this.viewport.offsetX) / this.viewport.scale,
      y: (screenY - this.viewport.offsetY) / this.viewport.scale
    };
  }

  private draw() {
    // clear
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // Only draw if images are ready
    if (this.imagesReady) {
      this.drawBackground();
      this.drawPlayer();
      this.drawSpeechBubble();
    } else {
      // Show loading state
      this.drawLoadingScreen();
    }

    if (this.showDebugGrid) {
      this.drawDebugGrid();
    }
  }

  private drawLoadingScreen() {
    this.ctx.fillStyle = '#856249';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    
    this.ctx.fillStyle = '#ffffff';
    this.ctx.font = '24px Arial';
    this.ctx.textAlign = 'center';
    this.ctx.fillText('Loading...', this.canvas.width / 2, this.canvas.height / 2);
  }

  private drawDebugGrid() {
    const { scale, offsetX, offsetY } = this.viewport;

    // bg occupies 80% of the world, centered
    const bgScale = 0.8;
    const bgWorldW = this.WORLD_WIDTH * bgScale; // 1024
    const bgWorldH = this.WORLD_HEIGHT * bgScale; // 576
    const bgOriginX = (this.WORLD_WIDTH - bgWorldW) / 2; // 128 in world coords
    const bgOriginY = (this.WORLD_HEIGHT - bgWorldH) / 2; // 72  in world coords

    // screen position of the background origin
    const screenBgX = offsetX + bgOriginX * scale;
    const screenBgY = offsetY + bgOriginY * scale;
    const screenBgW = bgWorldW * scale;
    const screenBgH = bgWorldH * scale;

    const step = 50; // background space pixels between grid lines

    this.ctx.save();
    this.ctx.lineWidth = 1;
    this.ctx.font = '10px monospace';

    // draw vertical lines (x axis)
    for (let bgX = 0; bgX <= bgWorldW; bgX += step) {
      const sx = screenBgX + bgX * scale;
      // alternate darkness for every 100 unit line
      this.ctx.strokeStyle = bgX % 100 === 0 ? 'rgba(0,0,0,0.85)' : 'rgba(0,0,0,0.35)';
      this.ctx.beginPath();
      this.ctx.moveTo(sx, screenBgY);
      this.ctx.lineTo(sx, screenBgY + screenBgH);
      this.ctx.stroke();

      // label at top
      this.ctx.fillStyle = 'rgba(0,0,0,0.9)';
      this.ctx.textAlign = 'left';
      this.ctx.fillText(String(bgX), sx + 2, screenBgY + 11);
    }

    // draw horizontal lines (y axis)
    for (let bgY = 0; bgY <= bgWorldH; bgY += step) {
      const sy = screenBgY + bgY * scale;
      this.ctx.strokeStyle = bgY % 100 === 0 ? 'rgba(0,0,0,0.85)' : 'rgba(0,0,0,0.35)';
      this.ctx.beginPath();
      this.ctx.moveTo(screenBgX, sy);
      this.ctx.lineTo(screenBgX + screenBgW, sy);
      this.ctx.stroke();

      // label at left
      this.ctx.fillStyle = 'rgba(0,0,0,0.9)';
      this.ctx.textAlign = 'left';
      this.ctx.fillText(String(bgY), screenBgX + 2, sy - 2);
    }

    // draw a small crosshair at player position for reference
    const playerScreen = this.worldToScreen(
      this.playerX + this.playerWidth / 2,
      this.playerY + this.playerHeight / 2
    );
    this.ctx.strokeStyle = 'rgba(255, 0, 0, 0.9)';
    this.ctx.lineWidth = 1.5;
    this.ctx.beginPath();
    this.ctx.moveTo(playerScreen.x - 8, playerScreen.y);
    this.ctx.lineTo(playerScreen.x + 8, playerScreen.y);
    this.ctx.moveTo(playerScreen.x, playerScreen.y - 8);
    this.ctx.lineTo(playerScreen.x, playerScreen.y + 8);
    this.ctx.stroke();

    // show player's bg space coords in corner
    const playerBgX = Math.round(this.playerX - bgOriginX);
    const playerBgY = Math.round(this.playerY - bgOriginY);
    this.ctx.fillStyle = 'rgba(255,0,0,0.95)';
    this.ctx.font = 'bold 12px monospace';
    this.ctx.textAlign = 'left';
    this.ctx.fillText(`player bg: (${playerBgX}, ${playerBgY})`, screenBgX + 4, screenBgY + screenBgH - 6);

    // legend
    this.ctx.fillStyle = 'rgba(0,0,0,0.8)';
    this.ctx.font = 'bold 12px monospace';
    this.ctx.fillText('G = toggle debug grid | coords = background-space px', screenBgX + 4, screenBgY + screenBgH + 16);

    this.ctx.restore();
  }

  private drawBackground() {
    // scale
    const worldScreenWidth = this.WORLD_WIDTH * this.viewport.scale;
    const worldScreenHeight = this.WORLD_HEIGHT * this.viewport.scale;
    
    const bgScale = 0.8;
    const bgWidth = worldScreenWidth * bgScale;
    const bgHeight = worldScreenHeight * bgScale;
    
    // center bg in the world
    const bgX = this.viewport.offsetX + (worldScreenWidth - bgWidth) / 2;
    const bgY = this.viewport.offsetY + (worldScreenHeight - bgHeight) / 2;
    
    // draw black border (outer walls)
    this.ctx.fillStyle = '#000000';
    this.ctx.fillRect(bgX - 4, bgY - 4, bgWidth + 8, bgHeight + 8);
    
    // always draw the base background first
    if (this.bgImage && this.bgImage.complete && this.bgImage.naturalWidth > 0) {
      this.ctx.drawImage(
        this.bgImage,
        bgX,
        bgY,
        bgWidth,
        bgHeight
      );
    } else {
      // draw placeholder while loading
      this.ctx.fillStyle = '#856249';
      this.ctx.fillRect(bgX, bgY, bgWidth, bgHeight);
    }
    
    // overlay the glow effect when it's the glow cycle
    if (this.bgImageSrc === 'assets/images/home-bg-glow.png' && 
        this.bgGlowImage && this.bgGlowImage.complete && this.bgGlowImage.naturalWidth > 0) {
      this.ctx.drawImage(
        this.bgGlowImage,
        bgX,
        bgY,
        bgWidth,
        bgHeight
      );
    }
  }

  private drawPlayer() {
    const screenPos = this.worldToScreen(this.playerX, this.playerY);
    const screenWidth = this.playerWidth * this.viewport.scale;
    const screenHeight = this.playerHeight * this.viewport.scale;
    
    // only draw player if image is loaded
    if (this.playerImage && this.playerImage.complete && this.playerImage.naturalWidth > 0) {
      this.ctx.drawImage(
        this.playerImage,
        screenPos.x,
        screenPos.y,
        screenWidth,
        screenHeight
      );
    }
  }

  private drawSpeechBubble() {
    // no speech bubble when popup is showing
    if (this.showPopup) {
      return;
    }
    
    const screenPos = this.worldToScreen(this.playerX + 100, this.playerY - 10);
    const screenWidth = 50 * this.viewport.scale;
    const screenHeight = 40 * this.viewport.scale;
    
    this.ctx.drawImage(
      this.speechBubbleImage,
      screenPos.x,
      screenPos.y,
      screenWidth,
      screenHeight
    );
  }

  private handleCanvasClick(event: MouseEvent) {
    const rect = this.canvas.getBoundingClientRect();
    const clickX = event.clientX - rect.left;
    const clickY = event.clientY - rect.top;
    
    // check if player was clicked first
    const playerScreenPos = this.worldToScreen(this.playerX, this.playerY);
    const playerScreenWidth = this.playerWidth * this.viewport.scale;
    const playerScreenHeight = this.playerHeight * this.viewport.scale;
    
    if (clickX >= playerScreenPos.x && clickX <= playerScreenPos.x + playerScreenWidth &&
        clickY >= playerScreenPos.y && clickY <= playerScreenPos.y + playerScreenHeight) {
      this.showPopup = true;
      return;
    }
    
    // check if speech bubble was clicked first
    const speechBubbleScreenPos = this.worldToScreen(this.playerX + 100, this.playerY - 10);
    const speechBubbleWidth = 50 * this.viewport.scale;
    const speechBubbleHeight = 40 * this.viewport.scale;
    
    if (clickX >= speechBubbleScreenPos.x && clickX <= speechBubbleScreenPos.x + speechBubbleWidth &&
        clickY >= speechBubbleScreenPos.y && clickY <= speechBubbleScreenPos.y + speechBubbleHeight) {
      this.showPopup = true;
      return;
    }
    
    // scale
    const worldScreenWidth = this.WORLD_WIDTH * this.viewport.scale;
    const worldScreenHeight = this.WORLD_HEIGHT * this.viewport.scale;
    const bgScale = 0.8;
    const bgWidth = worldScreenWidth * bgScale;
    const bgHeight = worldScreenHeight * bgScale;
    const bgX = this.viewport.offsetX + (worldScreenWidth - bgWidth) / 2;
    const bgY = this.viewport.offsetY + (worldScreenHeight - bgHeight) / 2;
    
    const bgWorldWidth = this.WORLD_WIDTH * bgScale; // 1024
    const bgWorldHeight = this.WORLD_HEIGHT * bgScale; // 576
    const worldX = ((clickX - bgX) / bgWidth) * bgWorldWidth;
    const worldY = ((clickY - bgY) / bgHeight) * bgWorldHeight;
    
    // check whether interactable
    this.checkObjectClick(worldX, worldY);
  }

  private handleInteraction() {
    // don't interact while the welcome popup is open
    if (this.showPopup) return;

    console.log('Z key pressed - checking interactions');
    // find the closest object that is both near and facing
    let closest: { obj: any; distance: number } | null = null;

    for (const obj of this.interactableObjects) {
      if (obj.name === 'speech-bubble') continue;

      const isNear = this.isPlayerNearObject(obj);
      const isFacing = this.isPlayerFacingObject(obj);
      const isOverlapping = this.isPlayerOverlappingObject(obj);
      console.log(`Object ${obj.name}: near=${isNear}, facing=${isFacing}, overlapping=${isOverlapping}`);

      if (isOverlapping || (isNear && isFacing)) {
        const distance = this.getDistanceToObject(obj);
        if (!closest || distance < closest.distance) {
          closest = { obj, distance };
        }
      }
    }

    if (closest) {
      console.log(`Interacting with ${closest.obj.name}`);
      this.navigateToPage(closest.obj.page);
    } else {
      console.log('No interactable objects found');
    }
  }

  private handleExit() {
    console.log('X key pressed - handling exit');
    // if popup is showing, close it
    if (this.showPopup) {
      this.closePopup();
    } else {
      // if not on home page, navigate to home
      this.router.navigate(['/']);
    }
  }

  private checkObjectClick(clickX: number, clickY: number) {
    // if click interactable, navigate to corresponding page
    for (const obj of this.interactableObjects) {
      if (this.isPointInObject(clickX, clickY, obj)) {
        this.navigateToPage(obj.page);
        return;
      }
    }
  }

  private getDistanceToObject(obj: any): number {
    const bgScale = 0.8;
    const bgWorldWidth = this.WORLD_WIDTH * bgScale;
    const bgWorldHeight = this.WORLD_HEIGHT * bgScale;
    const bgWorldX = (this.WORLD_WIDTH - bgWorldWidth) / 2;
    const bgWorldY = (this.WORLD_HEIGHT - bgWorldHeight) / 2;

    const objWorldX = bgWorldX + obj.x;
    const objWorldY = bgWorldY + obj.y;

    const playerCenterX = this.playerX + this.playerWidth / 2;
    const playerCenterY = this.playerY + this.playerHeight / 2;
    const objCenterX = objWorldX + obj.width / 2;
    const objCenterY = objWorldY + obj.height / 2;

    return Math.sqrt(
      Math.pow(playerCenterX - objCenterX, 2) +
      Math.pow(playerCenterY - objCenterY, 2)
    );
  }

  private isPlayerNearObject(obj: any): boolean {
    return this.getDistanceToObject(obj) < this.INTERACTION_RANGE;
  }

  private isPlayerOverlappingObject(obj: any): boolean {
    const bgScale = 0.8;
    const bgWorldX = (this.WORLD_WIDTH - this.WORLD_WIDTH * bgScale) / 2;
    const bgWorldY = (this.WORLD_HEIGHT - this.WORLD_HEIGHT * bgScale) / 2;

    const objWorldX = bgWorldX + obj.x;
    const objWorldY = bgWorldY + obj.y;

    return this.playerX < objWorldX + obj.width &&
           this.playerX + this.playerWidth > objWorldX &&
           this.playerY < objWorldY + obj.height &&
           this.playerY + this.playerHeight > objWorldY;
  }

  private isPlayerFacingObject(obj: any): boolean {
    // convert object background coordinates to world coordinates
    const bgScale = 0.8;
    const bgWorldWidth = this.WORLD_WIDTH * bgScale; // 1024
    const bgWorldHeight = this.WORLD_HEIGHT * bgScale; // 576
    const bgWorldX = (this.WORLD_WIDTH - bgWorldWidth) / 2; // 128
    const bgWorldY = (this.WORLD_HEIGHT - bgWorldHeight) / 2; // 72
    
    const objWorldX = bgWorldX + obj.x;
    const objWorldY = bgWorldY + obj.y;
    
    const playerCenterX = this.playerX + this.playerWidth / 2;
    const playerCenterY = this.playerY + this.playerHeight / 2;
    const objCenterX = objWorldX + obj.width / 2;
    const objCenterY = objWorldY + obj.height / 2;
    
    const dx = objCenterX - playerCenterX;
    const dy = objCenterY - playerCenterY;
    
    // check if player is looking at the object based on which way they're facing
    // use a more lenient angle check (45 degrees instead of strict directional)
    const angle = Math.atan2(dy, dx);
    const facingAngle = this.getFacingAngle();
    const angleDiff = Math.abs(angle - facingAngle);
    const normalizedAngleDiff = Math.min(angleDiff, 2 * Math.PI - angleDiff);
    
    return normalizedAngleDiff < Math.PI / 4; // 45 degrees tolerance
  }
  
  private getFacingAngle(): number {
    switch (this.playerFacing) {
      case 'up': return -Math.PI / 2;    // -90 degrees
      case 'down': return Math.PI / 2;   // 90 degrees
      case 'left': return Math.PI;       // 180 degrees
      case 'right': return 0;            // 0 degrees
      default: return 0;
    }
  }

  private isPointInObject(x: number, y: number, obj: any): boolean {
    return x >= obj.x && x <= obj.x + obj.width && 
           y >= obj.y && y <= obj.y + obj.height;
  }

  private navigateToPage(page: string) {
    switch (page) {
      case 'pc':
        this.router.navigate(['/pc']);
        break;
      case 'camera':
        this.router.navigate(['/camera']);
        break;
      case 'awards':
        this.router.navigate(['/awards']);
        break;
      case 'easel':
        this.router.navigate(['/easel']);
        break;
      case 'dance-mat':
        this.router.navigate(['/dance-mat']);
        break;
      case 'guitar':
        this.router.navigate(['/guitar']);
        break;
      case 'bookshelf':
        this.router.navigate(['/bookshelf']);
        break;
      case 'piano':
        this.router.navigate(['/piano']);
        break;
      default:
        console.log('Unknown page:', page);
    }
  }
  
  public closePopup() {
    this.showPopup = false;
    this.saveGameState();
  }
  
  public getFormattedText(): string {
    return this.popupText
      .replace(/\n/g, '<br>')
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>');
  }

  private restoreGameState() {
    // restore popup state
    this.showPopup = this.gameStateService.getShowPopup();

    // restore controls minimized state
    this.controlsMinimized = this.gameStateService.getControlsMinimized();

    // restore player position if it exists
    const savedPosition = this.gameStateService.getPlayerPosition();
    if (savedPosition) {
      this.playerX = savedPosition.x;
      this.playerY = savedPosition.y;
      this.playerFacing = savedPosition.facing;

      // update player image based on facing direction
      this.updatePlayerImage();
    }

    // mark that we've visited
    this.gameStateService.setHasVisited(true);
  }

  private saveGameState() {
    // save current player state
    this.gameStateService.setPlayerPosition(this.playerX, this.playerY, this.playerFacing);
    this.gameStateService.setShowPopup(this.showPopup);
  }

  public setControlsMinimized(value: boolean) {
    this.controlsMinimized = value;
    this.gameStateService.setControlsMinimized(value);
  }

  private updatePlayerImage() {
    switch (this.playerFacing) {
      case 'up':
        this.playerImage = this.playerSprites['assets/images/player-back-up.PNG'];
        break;
      case 'down':
        this.playerImage = this.playerSprites['assets/images/player-front-up.PNG'];
        break;
      case 'left':
        this.playerImage = this.playerSprites['assets/images/player-left-up.PNG'];
        break;
      case 'right':
        this.playerImage = this.playerSprites['assets/images/player-right-up.PNG'];
        break;
    }
  }
}
