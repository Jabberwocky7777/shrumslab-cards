import { noChange } from 'lit';
import { Directive, directive, type ElementPart } from 'lit/directive.js';
import { toCss, type Rgba } from '../lib/color.ts';

/**
 * Gives an element the colour of an alert, as the custom property --item. It only takes numbers
 * that were read by parseColor(), and sets one property: no style text is ever put together.
 * Without a colour the styles fall back to the warning colour.
 */
class ItemColor extends Directive {
  private shown?: string;

  render(_color: Rgba | undefined): unknown { return noChange; }

  override update(part: ElementPart, [color]: [Rgba | undefined]): unknown {
    const css = color && toCss(color);
    if (css !== this.shown) {
      const { style } = part.element as HTMLElement;
      if (css) style.setProperty('--item', css);
      else style.removeProperty('--item');
      this.shown = css;
    }
    return noChange;
  }
}

export const itemColor = directive(ItemColor);
