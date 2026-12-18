import { Directive, ElementRef, EventEmitter, HostListener, Output } from '@angular/core';

@Directive({ selector: '[appBackdropClose]' })
export class BackdropCloseDirective {
  @Output() appBackdropClose = new EventEmitter<void>();

  private pressedOnBackdrop = false;

  constructor(private readonly element: ElementRef<HTMLElement>) { }

  @HostListener('pointerdown', ['$event'])
  onPointerDown(event: PointerEvent): void {
    this.pressedOnBackdrop = event.target === this.element.nativeElement;
  }

  @HostListener('click', ['$event'])
  onClick(event: MouseEvent): void {
    if (this.pressedOnBackdrop && event.target === this.element.nativeElement) this.appBackdropClose.emit();
    this.pressedOnBackdrop = false;
  }
}
