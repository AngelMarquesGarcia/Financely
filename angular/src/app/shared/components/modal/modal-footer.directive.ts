import { Directive } from '@angular/core';

/**
 * Marks the element whose buttons replace the modal's default Close button. An empty one
 * (`<div appModalFooter></div>`) means no footer at all.
 */
@Directive({ selector: '[appModalFooter]' })
export class ModalFooter {}
