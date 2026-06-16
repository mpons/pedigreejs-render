/**
 * jsdom does not implement SVG geometry, so we provide the minimal shims the
 * render/zoom path touches: SVGSVGElement width/height/viewBox `baseVal`, and
 * getBBox.
 */
function num(el: Element, attr: string): number {
    const v = parseFloat(el.getAttribute(attr) || '')
    return Number.isNaN(v) ? 0 : v
}

const SVGSVG = (window as unknown as { SVGSVGElement?: typeof SVGSVGElement }).SVGSVGElement
const SVGEl = (window as unknown as { SVGElement?: typeof SVGElement }).SVGElement

if (SVGSVG) {
    Object.defineProperty(SVGSVG.prototype, 'width', {
        configurable: true,
        get() { return { baseVal: { value: num(this, 'width') } } },
    })
    Object.defineProperty(SVGSVG.prototype, 'height', {
        configurable: true,
        get() { return { baseVal: { value: num(this, 'height') } } },
    })
    Object.defineProperty(SVGSVG.prototype, 'viewBox', {
        configurable: true,
        get() {
            const parts = (this.getAttribute('viewBox') || '0 0 0 0').split(/[ ,]+/).map(Number)
            const [x = 0, y = 0, width = 0, height = 0] = parts
            return { baseVal: { x, y, width, height } }
        },
    })
}

if (SVGEl && !SVGEl.prototype.getBBox) {
    SVGEl.prototype.getBBox = function () {
        return { x: 0, y: 0, width: num(this, 'width'), height: num(this, 'height') }
    } as typeof SVGEl.prototype.getBBox
}
