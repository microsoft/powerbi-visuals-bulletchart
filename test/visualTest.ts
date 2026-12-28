/*
 *  Power BI Visualizations
 *
 *  Copyright (c) Microsoft Corporation
 *  All rights reserved.
 *  MIT License
 *
 *  Permission is hereby granted, free of charge, to any person obtaining a copy
 *  of this software and associated documentation files (the ""Software""), to deal
 *  in the Software without restriction, including without limitation the rights
 *  to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 *  copies of the Software, and to permit persons to whom the Software is
 *  furnished to do so, subject to the following conditions:
 *
 *  The above copyright notice and this permission notice shall be included in
 *  all copies or substantial portions of the Software.
 *
 *  THE SOFTWARE IS PROVIDED *AS IS*, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 *  IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 *  FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 *  AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 *  LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 *  OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 *  THE SOFTWARE.
 */

import powerbiVisualsApi from "powerbi-visuals-api";
import lodashSumby from "lodash.sumby";
import lodashIsnumber from "lodash.isnumber";
import lodashTakeright from "lodash.takeright";

// powerbi.extensibility.visual
import {BulletChartBuilder} from "./BulletChartBuilder";
import {BulletChartData} from "./BulletChartData";

// powerbi.extensibility.utils.test
import {pixelConverter} from "powerbi-visuals-utils-typeutils";
import {
    assertColorsMatch,
    clickElement,
    createSelectionId,
    getSolidColorStructuralObject,
    MockISelectionId,
    MockISelectionIdBuilder,
} from "powerbi-visuals-utils-testutils";

import {BulletChart, BulletChart as VisualClass} from "../src/visual";
import {BulletChartTooltipItem} from "../src/dataInterfaces";
import {areColorsEqual, isColorAppliedToElements} from "./helpers/helpers";
import {BulletChartOrientation} from "../src/enums";
import {BulletChartSettingsModel} from "../src/BulletChartSettingsModel";
import DataView = powerbiVisualsApi.DataView;
import fromPointToPixel = pixelConverter.fromPointToPixel;

export function roundTo(value: number | string, round: number): number {
    value = lodashIsnumber(value) ? value : parseFloat(value);
    return lodashIsnumber(value)
        ? parseFloat((<number>value).toFixed(round))
        : <any>value;
}

export function convertAnySizeToPixel(size: string, round?: number): number {
    let result: number;
    switch (lodashTakeright(size, 2).join("").toLowerCase()) {
        case "pt":
            result = fromPointToPixel(parseFloat(size));
            break;
        case "px":
            result = parseFloat(size);
            break;
    }

    return lodashIsnumber(round) ? roundTo(result, round) : result;
}

export function assertSizeMatch(
    actual: string,
    expected: string,
    invert?: boolean
): void {
    let matchers = expect(convertAnySizeToPixel(actual, 0));
    if (invert) {
        matchers = matchers.not;
    }

    return matchers.toBe(convertAnySizeToPixel(expected, 0));
}

describe("BulletChart", () => {
    let visualBuilder: BulletChartBuilder,
        defaultDataViewBuilder: BulletChartData,
        dataView: DataView,
        previousCreateSelectionId: any;
    let customMockISelectionIdBuilder;

    beforeEach(() => {
        let selectionIdIndex: number = 0;
        customMockISelectionIdBuilder = new MockISelectionIdBuilder();
        visualBuilder = new BulletChartBuilder(1000, 500);
        defaultDataViewBuilder = new BulletChartData();
        dataView = defaultDataViewBuilder.getDataView();

        previousCreateSelectionId = createSelectionId;
        customMockISelectionIdBuilder.createSelectionId = () => {
            return new MockISelectionId((selectionIdIndex++).toString());
        };
    });

    afterEach(() => {
        customMockISelectionIdBuilder.createSelectionId = previousCreateSelectionId;
    });

    describe("DOM tests", () => {
        it("svg element created", () => {
            expect(visualBuilder.mainElement).toBeInDOM;
        });

        it("update", (done) => {
            visualBuilder.updateRenderTimeout(dataView, () => {
                expect(
                    visualBuilder.mainElement.querySelector("g").querySelectorAll("text")
                        .length
                ).toBe(dataView.categorical.categories[0].values.length);

                expect(
                    (<HTMLElement>visualBuilder.element.querySelector(".bulletChart"))
                        .style["height"]
                ).toBe(`${visualBuilder.viewport.height}px`);

                expect(
                    (<HTMLElement>visualBuilder.element.querySelector(".bulletChart"))
                        .style["width"]
                ).toBe(`${visualBuilder.viewport.width}px`);

                done();
            });
        });

        it("update with illegal values", (done) => {
            defaultDataViewBuilder.valuesValue = [
                20000,
                420837,
                -3235,
                -3134,
                null,
                0,
                4,
                5,
            ];
            dataView = defaultDataViewBuilder.getDataView();

            visualBuilder.updateRenderTimeout(dataView, () => {
                expect(
                    (<HTMLElement[]>(
                        Array.from(visualBuilder.element.querySelectorAll(".rect"))
                    )).length
                ).toBe(0);
                done();
            });
        });

        it("if visual shouldn't be rendered bottom scrollbar shouldn't be visible", () => {
            dataView = defaultDataViewBuilder.getDataView([
                BulletChartData.ColumnCategory,
            ]);
            visualBuilder.update(dataView);
            expect(visualBuilder.mainElement.getBoundingClientRect().width).toBe(0);
        });

        it("should be smaller gap between bullets if axis is not rendered", () => {
            visualBuilder.updateFlushAllD3Transitions(dataView);

            let rangeRects: any = Array.from(visualBuilder.rangeRects);
            let yArray: number[] = rangeRects.map((e: HTMLElement) => {
                return parseFloat(e.getAttribute("y"));
            });

            dataView.metadata.objects = {
                axis: {
                    axis: false,
                },
            };

            visualBuilder.updateFlushAllD3Transitions(dataView);

            rangeRects = Array.from(visualBuilder.rangeRects);
            let yArrayWithNoAxis: number[] = rangeRects.map((e: HTMLElement) => {
                return parseFloat(e.getAttribute("y"));
            });

            expect(yArray[yArray.length - 1]).toBeGreaterThan(
                yArrayWithNoAxis[yArrayWithNoAxis.length - 1]
            );
        });

        it("horizontal content should end at the last bar's axis", () => {
            visualBuilder.updateFlushAllD3Transitions(dataView);

            const rects: Element[] = Array.from(visualBuilder.rangeRects);
            const lastBarBottom: number = Math.max(...rects.map(
                (e) => parseFloat(e.getAttribute("y")) + parseFloat(e.getAttribute("height"))));
            const contentHeight: number = parseFloat(visualBuilder.mainElement.getAttribute("height"));
            const svgTop: number = visualBuilder.mainElement.getBoundingClientRect().top;
            const lastAxisBottom: number = Math.max(...Array.from(visualBuilder.mainElement.querySelectorAll("g.axis"))
                .map((e) => e.getBoundingClientRect().bottom - svgTop));

            expect(contentHeight).toBeGreaterThanOrEqual(lastAxisBottom);
            expect(contentHeight - lastBarBottom).toBeLessThanOrEqual(20);
        });

        [
            { name: "second target markers", selector: "line.target2", labels: { show: false } },
            { name: "category labels", selector: "text.categoryLabel", labels: { fontSize: 30 } },
        ].forEach(({ name, selector, labels }) => {
            it(`horizontal content should not clip ${name} below a thin bar`, () => {
                dataView.metadata.objects = {
                    axis: { axis: false },
                    general: { barSize: 1 },
                    values: { targetValue2: 5 },
                    labels,
                };
                visualBuilder.updateFlushAllD3Transitions(dataView);

                const contentHeight: number = parseFloat(visualBuilder.mainElement.getAttribute("height"));
                const elements: SVGGraphicsElement[] = Array.from(visualBuilder.mainElement.querySelectorAll(selector));
                const lowestBottom: number = Math.max(...elements.map((e) => e.getBBox().y + e.getBBox().height));

                expect(elements.length).toBeGreaterThan(0);
                expect(contentHeight).toBeGreaterThanOrEqual(lowestBottom);
            });
        });

        it("horizontal content should include the high contrast outline of the last bar", () => {
            visualBuilder.visualHost.colorPalette.isHighContrast = true;
            visualBuilder.visualHost.colorPalette.background = { value: "#000000" };
            visualBuilder.visualHost.colorPalette.foreground = { value: "#ff00ff" };
            dataView.metadata.objects = { axis: { axis: false }, labels: { show: false } };
            visualBuilder.updateFlushAllD3Transitions(dataView);

            const contentHeight: number = parseFloat(visualBuilder.mainElement.getAttribute("height"));
            const lastBarBottom: number = Math.max(...Array.from(visualBuilder.rangeRects).map(
                (e: Element) => parseFloat(e.getAttribute("y")) + parseFloat(e.getAttribute("height"))));

            expect(contentHeight).toBeGreaterThanOrEqual(lastBarBottom + 0.5);
        });

        it("horizontal content should not reserve space for an absent second target marker", () => {
            dataView.metadata.objects = {
                axis: { axis: false },
                general: { barSize: 1 },
                labels: { show: false },
            };
            visualBuilder.updateFlushAllD3Transitions(dataView);

            const contentHeight: number = parseFloat(visualBuilder.mainElement.getAttribute("height"));
            const lastBarBottom: number = Math.max(...Array.from(visualBuilder.rangeRects).map(
                (e: Element) => parseFloat(e.getAttribute("y")) + parseFloat(e.getAttribute("height"))));

            const valueBottom: number = Math.max(...Array.from(visualBuilder.valueRects).map(
                (e: Element) => parseFloat(e.getAttribute("y")) + parseFloat(e.getAttribute("height"))
                    + parseFloat(getComputedStyle(e).strokeWidth) / 2));

            expect(visualBuilder.mainElement.querySelectorAll("line.target2").length).toBe(0);
            expect(contentHeight).toBeGreaterThanOrEqual(valueBottom);
            expect(contentHeight).toBeLessThanOrEqual(lastBarBottom + 1);
        });

        it("horizontal content should have no height when there are no bars", () => {
            dataView.categorical.categories[0].values = [];
            dataView.categorical.values.forEach((column) => column.values = []);
            visualBuilder.updateFlushAllD3Transitions(dataView);

            expect(visualBuilder.rangeRects.length).toBe(0);
            expect(parseFloat(visualBuilder.mainElement.getAttribute("height"))).toBe(0);
        });

        it("vertical bars should be spaced by bar size plus default padding", () => {
            dataView.metadata.objects = {
                orientation: { orientation: BulletChartOrientation.VerticalTop },
            };
            visualBuilder.updateFlushAllD3Transitions(dataView);

            const xPositions: number[] = [...new Set(Array.from(visualBuilder.rangeRects)
                .map((e: Element) => parseFloat(e.getAttribute("x"))))].sort((a, b) => a - b);

            expect(xPositions[1] - xPositions[0]).toBe(100);
            expect(parseFloat(visualBuilder.mainElement.getAttribute("width")))
                .toBe(xPositions.length * 100 + 70);
        });

        const distinctPositions = (attribute: "x" | "y"): number[] => [...new Set(Array.from(visualBuilder.rangeRects)
            .map((e: Element) => parseFloat(e.getAttribute(attribute))))].sort((a, b) => a - b);

        const tickTexts = (): string[] => Array.from(visualBuilder.axis[0].querySelectorAll(".tick text"))
            .map((e: Element) => e.textContent)
            .filter(Boolean);

        it("small custom spacing should not let an axis cover the next horizontal bar", () => {
            dataView.metadata.objects = {
                general: { customBarSpacing: true, barSpacing: 5, barSize: 25 },
            };
            visualBuilder.updateFlushAllD3Transitions(dataView);

            const yPositions: number[] = distinctPositions("y");

            expect(yPositions[1] - yPositions[0]).toBe(25 + 20);
        });

        it("small custom spacing should leave room for each vertical axis", () => {
            dataView.metadata.objects = {
                orientation: { orientation: BulletChartOrientation.VerticalTop },
                general: { customBarSpacing: true, barSpacing: 5, barSize: 25 },
            };
            visualBuilder.updateFlushAllD3Transitions(dataView);

            const xPositions: number[] = distinctPositions("x");
            const widestLabel: number = Math.max(...Array.from(visualBuilder.element.querySelectorAll(".axis .tick text"))
                .map((e: SVGTextElement) => e.getComputedTextLength()));

            expect(xPositions[1] - xPositions[0]).toBeGreaterThanOrEqual(25 + widestLabel);
        });

        it("large axis font should show whole horizontal tick labels", () => {
            visualBuilder.updateFlushAllD3Transitions(dataView);
            const allLabels: string[] = tickTexts();

            dataView.metadata.objects = { axis: { axisFont: undefined, axisFontSize: 30 } };
            visualBuilder.updateFlushAllD3Transitions(dataView);
            const largeLabels: string[] = tickTexts();

            expect(largeLabels.length).toBeGreaterThan(0);
            expect(largeLabels.filter((text: string) => text.includes("..."))).toEqual([]);
        });

        it("large axis font should widen the space beside vertical bars", () => {
            dataView.metadata.objects = {
                orientation: { orientation: BulletChartOrientation.VerticalTop },
                axis: { axisFontSize: 30 },
            };
            visualBuilder.updateFlushAllD3Transitions(dataView);

            expect(tickTexts().filter((text: string) => text.includes("..."))).toEqual([]);
            expect(distinctPositions("x")[0]).toBeGreaterThan(70);
        });

        it("measure units should use the whole category column", () => {
            dataView.metadata.objects = { axis: { measureUnits: "USD millions" } };
            visualBuilder.updateFlushAllD3Transitions(dataView);
            const units: SVGTextElement = visualBuilder.measureUnits[0] as unknown as SVGTextElement;

            expect(units.textContent).toBe("USD millions");
            expect(units.getBoundingClientRect().right)
                .toBeLessThanOrEqual(visualBuilder.rangeRects[0].getBoundingClientRect().left);
        });

        it("reversed measure units should use the automatic category column", () => {
            dataView.metadata.objects = {
                orientation: { orientation: BulletChartOrientation.HorizontalRight },
                labels: { autoWidth: true },
                axis: { measureUnits: "USD millions", unitsFontSize: 20 },
            };
            visualBuilder.updateFlushAllD3Transitions(dataView);

            expect(visualBuilder.measureUnits[0].textContent).toBe("USD millions");
        });

        it("measure units should be measured with their own font", () => {
            // "i" is far wider in Courier New than in the default font.
            const measureUnits: string = "i".repeat(10);
            const unitsFont = { unitsFont: undefined, unitsFontFamily: "Courier New", unitsFontSize: 20 };
            dataView.metadata.objects = { labels: { autoWidth: true }, axis: { measureUnits, ...unitsFont } };
            visualBuilder.updateFlushAllD3Transitions(dataView);
            const units: SVGTextElement = visualBuilder.measureUnits[0] as unknown as SVGTextElement;

            expect(units.textContent).toBe(measureUnits);
            expect(units.getBoundingClientRect().right)
                .toBeLessThanOrEqual(visualBuilder.rangeRects[0].getBoundingClientRect().left);
        });

        it("horizontal tick labels should not pass the ends of the axis", () => {
            const outside: string[] = [];

            for (const axisFontSize of [20, 30, 40]) {
                for (let width: number = 150; width <= 600; width += 10) {
                    dataView.metadata.objects = { axis: { axisFont: undefined, axisFontSize } };
                    visualBuilder.viewport = { height: 500, width };
                    visualBuilder.updateFlushAllD3Transitions(dataView);

                    visualBuilder.element.querySelectorAll(".axis").forEach((axis: SVGGElement) => {
                        const domain: DOMRect = axis.querySelector(".domain").getBoundingClientRect();
                        axis.querySelectorAll(".tick text").forEach((label: SVGTextElement) => {
                            const box: DOMRect = label.getBoundingClientRect();
                            const isShownInFull: boolean = !!label.textContent && !label.textContent.includes("...");
                            if (isShownInFull && label.style.textAnchor && box.width <= domain.width
                                && (box.left < domain.left - 2 || box.right > domain.right + 2)) {
                                outside.push(`${axisFontSize}pt ${width}px ${label.textContent}`);
                            }
                        });
                    });
                }
            }

            expect(outside).toEqual([]);
        });

        it("large units font should widen the automatic category column", () => {
            const objects = { labels: { autoWidth: true }, axis: { measureUnits: "USD millions" } };
            dataView.metadata.objects = objects;
            visualBuilder.updateFlushAllD3Transitions(dataView);
            const defaultBarStart: number = distinctPositions("x")[0];

            dataView.metadata.objects = { ...objects, axis: { ...objects.axis, unitsFontSize: 27 } };
            visualBuilder.updateFlushAllD3Transitions(dataView);

            expect(distinctPositions("x")[0]).toBeGreaterThan(defaultBarStart);
            expect(visualBuilder.measureUnits[0].textContent).toBe("USD millions");
        });

        it("only defined ranges should be visible", (done) => {
            dataView = defaultDataViewBuilder.getDataView([
                BulletChartData.ColumnCategory,
                BulletChartData.ColumnValue,
                BulletChartData.ColumnTargetValue,
            ]);

            dataView.metadata.objects = {
                values: {
                    targetValue: undefined,
                    targetValue2: undefined,
                    minimumPercent: 0,
                    needsImprovementPercent: 25,
                    satisfactoryPercent: null,
                    goodPercent: 100,
                    veryGoodPercent: 150,
                    maximumPercent: 200,
                },
            };

            visualBuilder.updateRenderTimeout(dataView, () => {
                let valuesLength: number =
                        dataView.categorical.categories[0].values.length,
                    rangeRects: any = Array.from(visualBuilder.rangeRects).filter(
                        (e, i) => parseFloat(e.getAttribute("width")) > 0
                    ),
                    settings: BulletChartSettingsModel = visualBuilder.getSettings();

                let badRange: SVGElement[] = rangeRects.filter(
                    (element: HTMLElement) => {
                        return areColorsEqual(
                            element.style["fill"],
                            settings.colors.minColor.value.value
                        );
                    }
                );

                let needsImprovementRange: SVGElement[] = rangeRects.filter(
                    (element: HTMLElement) => {
                        return areColorsEqual(
                            element.style["fill"],
                            settings.colors.needsImprovementColor.value.value
                        );
                    }
                );

                let satisfactoryRange: SVGElement[] = rangeRects.filter(
                    (element: HTMLElement) => {
                        return areColorsEqual(
                            element.style["fill"],
                            settings.colors.satisfactoryColor.value.value
                        );
                    }
                );

                let goodRange: SVGElement[] = rangeRects.filter(
                    (element: HTMLElement) => {
                        return areColorsEqual(
                            element.style["fill"],
                            settings.colors.goodColor.value.value
                        );
                    }
                );

                let veryGoodRange: SVGElement[] = rangeRects.filter(
                    (element: HTMLElement) => {
                        return areColorsEqual(
                            element.style["fill"],
                            settings.colors.veryGoodColor.value.value
                        );
                    }
                );

                expect(badRange.length).toEqual(valuesLength);
                expect(needsImprovementRange.length).toEqual(valuesLength);
                expect(satisfactoryRange.length).toEqual(0);
                expect(goodRange.length).toEqual(valuesLength);
                expect(veryGoodRange.length).toEqual(valuesLength);

                done();
            });
        });

        it("x axis labels should be tailored", (done) => {
            dataView = defaultDataViewBuilder.getDataView(
                [
                    BulletChartData.ColumnCategory,
                    BulletChartData.ColumnValue,
                    BulletChartData.ColumnTargetValue,
                ],
                (source) => {
                    switch (source.displayName) {
                        case BulletChartData.ColumnValue:
                            source.format = "0.00 %;-0.00 %;0.00 %";
                            break;
                    }
                }
            );

            dataView.metadata.objects = {
                values: {
                    satisfactoryPercent: 1e250,
                },
            };

            visualBuilder.updateRenderTimeout(dataView, () => {
                let ticks: HTMLElement[] = Array.from(
                        visualBuilder.axis[0].querySelectorAll("g.tick")
                    ),
                    ticksLengthSum = lodashSumby(
                        ticks,
                        (e: Element) => e.getBoundingClientRect().width
                    );

                expect(ticksLengthSum).toBeLessThan(visualBuilder.viewport.width);

                done();
            });
        });

        it("multi-selection test", () => {
            visualBuilder.updateFlushAllD3Transitions(dataView);

            let grouped: SVGElement[][] = visualBuilder.rangeRectsGrouped;

            let firstBar: HTMLElement = <HTMLElement>(<unknown>grouped[0][0]);
            let secondBar: HTMLElement = <HTMLElement>(<unknown>grouped[1][0]);
            let thirdBar: HTMLElement = <HTMLElement>(<unknown>grouped[2][0]);

            clickElement(firstBar);
            clickElement(secondBar, true);

            expect(firstBar.style["opacity"]).toBe("1");
            expect(secondBar.style["opacity"]).toBe("1");
            expect(parseFloat(thirdBar.style["opacity"])).toBeLessThan(1);
        });
    });

    describe("Format settings test", () => {
        describe("Category labels", () => {
            beforeEach(() => {
                dataView.metadata.objects = {
                    labels: {
                        show: true,
                    },
                };
            });

            it("show", () => {
                dataView.metadata.objects = {
                    labels: {
                        show: false,
                    },
                };

                visualBuilder.updateFlushAllD3Transitions(dataView);

                expect(visualBuilder.categoryLabels).not.toBeInDOM;
            });

            it("font size", () => {
                let fontSize: number = 25;

                dataView.metadata.objects.labels.fontSize = fontSize;

                visualBuilder.updateFlushAllD3Transitions(dataView);
                Array.from(visualBuilder.categoryLabels).forEach((e) =>
                    assertSizeMatch(e.getAttribute("font-size"), fontSize + "pt")
                );
            });
        });
        describe("Legend", () => {
            it("underline color matches the text color", () => {
                const labelColor: string = "#FF0000";

                dataView.metadata.objects = {
                    legend: {
                        show: true,
                        fontUnderline: true,
                        labelColor: { solid: { color: labelColor } },
                    },
                };

                visualBuilder.updateFlushAllD3Transitions(dataView);

                const legendTexts = Array.from(visualBuilder.element.querySelectorAll<SVGElement>(".legendItem text"));
                expect(legendTexts.length).toBeGreaterThan(0);

                legendTexts.forEach((text) => {
                    expect(areColorsEqual(text.style.fill, labelColor)).toBeTrue();
                    // SVG paints the underline with the fill of the declaring element, so it must be the text itself
                    expect(text.style.textDecorationLine).toBe("underline");
                    expect((text.parentElement as unknown as SVGElement).style.textDecorationLine).toBe("");
                });
            });
        });
    });

    describe("Orientation", () => {
        it("orientation", () => {
            dataView.metadata.objects = {
                orientation: {
                    orientation: BulletChartOrientation.HorizontalLeft,
                },
            };

            visualBuilder.updateFlushAllD3Transitions(dataView);
            Array.from(visualBuilder.categoryLabels).forEach((e) =>
                expect(parseFloat(e.getAttribute("x"))).toBeLessThan(
                    visualBuilder.viewport.width / 2
                )
            );

            dataView.metadata.objects.orientation.orientation =
                BulletChartOrientation.HorizontalRight;
            visualBuilder.updateFlushAllD3Transitions(dataView);
            Array.from(visualBuilder.categoryLabels).forEach((e) =>
                expect(parseFloat(e.getAttribute("x"))).toBeGreaterThan(
                    visualBuilder.viewport.width / 2
                )
            );

            dataView.metadata.objects.orientation.orientation =
                BulletChartOrientation.VerticalTop;
            visualBuilder.updateFlushAllD3Transitions(dataView);
            Array.from(visualBuilder.categoryLabels).forEach((e) =>
                expect(parseFloat(e.getAttribute("y"))).toBeLessThan(
                    visualBuilder.viewport.height / 2
                )
            );

            dataView.metadata.objects.orientation.orientation =
                BulletChartOrientation.VerticalBottom;
            visualBuilder.updateFlushAllD3Transitions(dataView);
            Array.from(visualBuilder.categoryLabels).forEach((e) =>
                expect(parseFloat(e.getAttribute("y"))).toBeGreaterThan(
                    visualBuilder.viewport.height / 2
                )
            );
        });
    });

    describe("Colors", () => {
        it("minimum", () => {
            let color = "#000000";

            dataView.metadata.objects = {
                colors: {
                    minColor: getSolidColorStructuralObject(color),
                },
            };

            visualBuilder.updateFlushAllD3Transitions(dataView);
            visualBuilder.rangeRectsGrouped.forEach((el) =>
                assertColorsMatch(el[0].style["fill"], color)
            );
        });

        it("needs improvement", () => {
            let color = "#111111";

            dataView.metadata.objects = {
                colors: {
                    needsImprovementColor: getSolidColorStructuralObject(color),
                },
            };

            visualBuilder.updateFlushAllD3Transitions(dataView);
            visualBuilder.rangeRectsGrouped.forEach((el) =>
                assertColorsMatch(el[1].style["fill"], color)
            );
        });

        it("satisfactory", () => {
            let color = "#222222";

            dataView.metadata.objects = {
                colors: {
                    satisfactoryColor: getSolidColorStructuralObject(color),
                },
            };

            visualBuilder.updateFlushAllD3Transitions(dataView);
            visualBuilder.rangeRectsGrouped.forEach((el) =>
                assertColorsMatch(el[2].style["fill"], color)
            );
        });

        it("good", () => {
            let color = "#333333";

            dataView.metadata.objects = {
                colors: {
                    goodColor: getSolidColorStructuralObject(color),
                },
            };

            visualBuilder.updateFlushAllD3Transitions(dataView);
            visualBuilder.rangeRectsGrouped.forEach((el) =>
                assertColorsMatch(el[3].style["fill"], color)
            );
        });

        it("very good", () => {
            let color = "#444444";

            dataView.metadata.objects = {
                colors: {
                    veryGoodColor: getSolidColorStructuralObject(color),
                },
            };

            visualBuilder.updateFlushAllD3Transitions(dataView);
            visualBuilder.rangeRectsGrouped.forEach((el) =>
                assertColorsMatch(el[4].style["fill"], color)
            );
        });

        it("bullet", () => {
            let color = "#999999";

            dataView.metadata.objects = {
                colors: {
                    bulletColor: getSolidColorStructuralObject(color),
                },
            };

            visualBuilder.updateFlushAllD3Transitions(dataView);
            Array.from(visualBuilder.valueRects).forEach((e) =>
                assertColorsMatch(e.style["fill"], color)
            );
        });
    });

    describe("Axis", () => {
        beforeEach(() => {
            dataView.metadata.objects = {
                labels: {
                    show: true,
                },
                axis: {},
            };
        });

        it("show", () => {
            dataView.metadata.objects.axis.axis = false;

            visualBuilder.updateFlushAllD3Transitions(dataView);
            expect(visualBuilder.element.querySelectorAll(".axis").length).toBe(0);
        });

        it("axis color", () => {
            let color = "#333333";
            dataView.metadata.objects.axis.axisColor =
                getSolidColorStructuralObject(color);

            visualBuilder.updateFlushAllD3Transitions(dataView);
            expect(visualBuilder.element.querySelector(".axis")).toBeDefined();
            visualBuilder.axis.forEach((el) => {
                assertColorsMatch(el.querySelector("line").style["stroke"], color);
            });
        });

        it("measure units", () => {
            let measureUnits = "someUnits";
            dataView.metadata.objects.axis.measureUnits = measureUnits;

            visualBuilder.updateFlushAllD3Transitions(dataView);

            expect(visualBuilder.measureUnits.length).toBeGreaterThan(0);
            visualBuilder.measureUnits.forEach((e) =>
                expect(e.textContent).toBe(measureUnits)
            );
        });

        it("units color", () => {
            let color = "#333333";
            dataView.metadata.objects.axis.measureUnits = "someUnits";
            dataView.metadata.objects.axis.unitsColor =
                getSolidColorStructuralObject(color);

            visualBuilder.updateFlushAllD3Transitions(dataView);
            visualBuilder.measureUnits.forEach((e: SVGElement) =>
                assertColorsMatch(e.getAttribute("fill"), color)
            );
        });
    });

    describe("Gridlines", () => {
        beforeEach(() => {
            dataView.metadata.objects = {
                axis: {},
                syncAxis: {
                    showMainAxis: true,
                    gridlines: true,
                },
            };
        });

        // Display units make the axis labels formatted strings; gridlines must still use numeric ticks.
        [1000, 1000000, 1000000000].forEach((displayUnits: number) => {
            it(`should be rendered at numeric positions when axis display units are ${displayUnits}`, () => {
                dataView.metadata.objects.axis.axisDisplayFormat = displayUnits;

                visualBuilder.updateFlushAllD3Transitions(dataView);

                const gridlines: SVGLineElement[] = Array.from(visualBuilder.gridlines);
                expect(gridlines.length).toBeGreaterThan(0);

                gridlines.forEach((line: SVGLineElement) => {
                    expect(isFinite(parseFloat(line.getAttribute("x1")))).toBe(true);
                    expect(isFinite(parseFloat(line.getAttribute("x2")))).toBe(true);
                    expect(isFinite(parseFloat(line.getAttribute("y1")))).toBe(true);
                    expect(isFinite(parseFloat(line.getAttribute("y2")))).toBe(true);
                });
            });
        });

        it("should not be rendered when gridlines are turned off", () => {
            dataView.metadata.objects.syncAxis.gridlines = false;

            visualBuilder.updateFlushAllD3Transitions(dataView);

            expect(visualBuilder.gridlines.length).toBe(0);
        });
        [
            { persisted: "dotted", capitalized: "Dotted" },
            { persisted: "dashed", capitalized: "Dashed" },
            { persisted: "solid", capitalized: "Solid" },
        ].forEach(({ persisted, capitalized }) => {
            it(`should keep the persisted "${persisted}" line style`, () => {
                dataView.metadata.objects.syncAxis.lineStyle = persisted;

                visualBuilder.updateFlushAllD3Transitions(dataView);

                dataView.metadata.objects.syncAxis.lineStyle = capitalized;
                const expectedBuilder = new BulletChartBuilder(1000, 500);
                expectedBuilder.updateFlushAllD3Transitions(dataView);

                const dashArray = (builder: BulletChartBuilder) =>
                    Array.from(builder.gridlines).map((line) => line.getAttribute("stroke-dasharray"));

                expect(visualBuilder.gridlines.length).toBeGreaterThan(0);
                expect(dashArray(visualBuilder)).toEqual(dashArray(expectedBuilder));
            });
        });
    });

    describe("computeRenderedColors", () => {
        // Regression: a leading category without any defined range used to abort color detection for all following bars.
        it("should collect colors of bars that follow a category without defined ranges", () => {
            visualBuilder.updateFlushAllD3Transitions(dataView);

            const categoricalValues = {
                Category: ["One", "Two"],
                Value: [2, 4],
                TargetValue: [3, 3],
                Minimum: [0, 0],
                NeedsImprovement: undefined,
                Satisfactory: [undefined, 2],
                Good: [undefined, 4],
                VeryGood: undefined,
                Maximum: [6, 6],
                TargetValue2: undefined,
            };

            const renderedColors = visualBuilder.computeRenderedColors(
                { Value: dataView.categorical.values[0] },
                categoricalValues
            );

            expect(renderedColors.satisfactoryColor).toBe(true);
            expect(renderedColors.goodColor).toBe(true);
        });
    });

    describe("createTooltipInfo", () => {
        it("should return an empty array if metadata isn't defined", () => {
            const tooltipItems: BulletChartTooltipItem[] = <BulletChartTooltipItem[]>[
                {
                    value: "Microsoft",
                    metadata: undefined,
                },
                {
                    value: "Power BI",
                    metadata: null,
                },
            ];

            expect(VisualClass.CREATETOOLTIPINFO(tooltipItems).length).toBe(0);
        });
    });

    describe("highlight", () => {
        it("should respect category highlight", () => {
            const highlightsArray: number[] = [
                1,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
            ];
            dataView.categorical.values[0].highlights = highlightsArray;

            visualBuilder.updateFlushAllD3Transitions(dataView);

            visualBuilder.rangeRectsGrouped[0].forEach((el) =>
                expect(el.style["opacity"]).toBe("1")
            );

            visualBuilder.rangeRectsGrouped.forEach((x, i) => {
                if (i !== 0) {
                    x.forEach((el) => expect(el.style["opacity"]).not.toBe("1"));
                }
            });
        });
    });

    describe("tick count tests", () => {
        it("should calculate fit count of ticks using viewport length", () => {
            const tinyViewportLength: number = 10,
                smallViewportLength: number = 100,
                mediumViewportLength: number = 200,
                bigViewportLength: number = 500,
                lengthArray: number[] = [
                    tinyViewportLength,
                    smallViewportLength,
                    mediumViewportLength,
                    bigViewportLength,
                ];

            lengthArray.forEach((x) => {
                expect(VisualClass.GETFITTICKSCOUNT(x)).toBeGreaterThan(0);
            });
        });
    });

    describe("formatting option limitation test", () => {
        it("should limit values correctly", () => {
            dataView.metadata.objects = {
                values: {
                    minimumPercent: 100,
                    maximumPercent: 0,
                },
                labels: {
                    maxWidth: 0,
                },
            };

            visualBuilder.updateFlushAllD3Transitions(dataView);
            let sett = visualBuilder.getSettings();
            expect(sett.values.minimumPercent).not.toBeGreaterThan(
                sett.values.maximumPercent.value
            );
            expect(sett.labels.maxWidth.value).not.toBe(0);
        });
    });

    describe("Capabilities tests", () => {
        it("all items having displayName should have displayNameKey property", async () => {
            let capabilities = await fetch("base/capabilities.json");
            let jsonData = await capabilities.json();

            let objectsChecker = (obj) => {
                for (let property of Object.keys(obj)) {
                    let value: any = obj[property];

                    if (value.displayName) {
                        expect(value.displayNameKey).toBeDefined();
                    }

                    if (typeof value === "object") {
                        objectsChecker(value);
                    }
                }
            };

            objectsChecker(jsonData);
        });
    });

    describe("high contrast mode test", () => {
        const backgroundColor: string = "#000000";
        const foregroundColor: string = "#ff00ff";

        beforeEach(() => {
            visualBuilder.visualHost.colorPalette.isHighContrast = true;

            visualBuilder.visualHost.colorPalette.background = {
                value: backgroundColor,
            };
            visualBuilder.visualHost.colorPalette.foreground = {
                value: foregroundColor,
            };
        });

        it("should not use fill style", (done) => {
            visualBuilder.updateRenderTimeout(dataView, () => {
                const valueRects: SVGElement[] = Array.from(visualBuilder.valueRects);
                const rangeRects: SVGElement[] = Array.from(visualBuilder.rangeRects);

                expect(isColorAppliedToElements(valueRects, null, "fill"));
                expect(isColorAppliedToElements(rangeRects, null, "fill"));
                done();
            });
        });

        it("should use stroke style", (done) => {
            visualBuilder.updateRenderTimeout(dataView, () => {
                const valueRects: SVGElement[] = Array.from(visualBuilder.valueRects);
                const rangeRects: SVGElement[] = Array.from(visualBuilder.rangeRects);

                expect(isColorAppliedToElements(valueRects, null, "stroke"));
                expect(isColorAppliedToElements(rangeRects, null, "stroke"));
                done();
            });
        });

        it("should outline color bucket rects with the foreground color", (done) => {
            visualBuilder.updateRenderTimeout(dataView, () => {
                const rangeRects: SVGElement[] = Array.from(visualBuilder.rangeRects);

                expect(rangeRects.length).toBeGreaterThan(0);
                rangeRects.forEach((rect: SVGElement) => {
                    expect(rect.style["stroke"]).not.toBe("none");
                    assertColorsMatch(rect.style["stroke"], foregroundColor);
                    expect(parseFloat(rect.style["stroke-width"])).toBeGreaterThan(0);
                });
                done();
            });
        });
    });

    describe("empty categories", () => {
        let rangeRects: SVGElement[];
        let valueRects: SVGElement[];

        beforeEach(() => {
            dataView = defaultDataViewBuilder.getDataView(
                [
                    BulletChartData.ColumnCategory,
                    BulletChartData.ColumnValue,
                    BulletChartData.ColumnTargetValue,
                    BulletChartData.ColumnSatisfactory,
                    BulletChartData.ColumnGood,
                    BulletChartData.ColumnMaximum,
                ],
                undefined,
                false
            );
            visualBuilder.update(dataView);

            rangeRects = Array.from(visualBuilder.rangeRects);
            valueRects = Array.from(visualBuilder.valueRects);
        });

        it("should visual's elements be rendered", (done) => {
            visualBuilder.updateRenderTimeout(dataView, () => {
                expect(rangeRects.length).not.toBe(0);
                expect(valueRects.length).not.toBe(0);
                done();
            });
        });
    });

    describe('CALCULATE_RANGE_VALUE_BASED_ON_PERCENTAGE', () => {
        it('returns the value when it is defined', () => {
            const result = BulletChart.CALCULATE_ADJUSTED_VALUE_BASED_ON_TARGET(5, 20, 10);
            expect(result).toBe(5);
        });

        it('calculate the value when minimum is not defined', () => {
            const result = BulletChart.CALCULATE_ADJUSTED_VALUE_BASED_ON_TARGET(null, 50, 10);
            expect(result).toBe(5); // 50% of the difference between 10 and 0
        });

        it('returns null when percentage is less than 0', () => {
            const result = BulletChart.CALCULATE_ADJUSTED_VALUE_BASED_ON_TARGET(Infinity, -50, 10);
            expect(result).toBeNull();
        });

        it("returns the percentage of the target when value is not finite and minimum is positive (ignored)", () => {
            const result = BulletChart.CALCULATE_ADJUSTED_VALUE_BASED_ON_TARGET(Infinity, 50, 10, 2);
            expect(result).toBe(5);
        });

        it('calculate the value when value is not finite and minimum is negative', () => {
            const result = BulletChart.CALCULATE_ADJUSTED_VALUE_BASED_ON_TARGET(Infinity, 50, 10, -2);
            expect(result).toBe(4); // 50% of the difference between 10 and -2 minus 2
        });

        it("returns the target value when percent is 100%", () => {
            const target = 15;
            const result = BulletChart.CALCULATE_ADJUSTED_VALUE_BASED_ON_TARGET(Infinity, 100, target);
            expect(result).toBe(target);
        })

        it('calculate the value when percent is 100%', () => {
            const result = BulletChart.CALCULATE_ADJUSTED_VALUE_BASED_ON_TARGET(Infinity, 100, 7, -2);
            expect(result).toBe(7);
        });

        it('calculates the value when percent is 200%', () => {
            const result = BulletChart.CALCULATE_ADJUSTED_VALUE_BASED_ON_TARGET(Infinity, 200, 10, -2);
            expect(result).toBe(22);
        });

        it('returns value when targetValue or percent are not finite numbers or null', () => {
            const value = 5;
            const result = BulletChart.CALCULATE_ADJUSTED_VALUE_BASED_ON_TARGET(value, null, 10);
            expect(result).toBe(value);
        });

        it("returns null when value is null and target is null", () => {
            const result = BulletChart.CALCULATE_ADJUSTED_VALUE_BASED_ON_TARGET(null, 50, null);
            expect(result).toBeNull();
        });

        it("returns null when value is null and target is not finite", () => {
            const result = BulletChart.CALCULATE_ADJUSTED_VALUE_BASED_ON_TARGET(null, 50, Infinity);
            expect(result).toBeNull();
        });

        it("returns null when value is null and percent is null", () => {
            const result = BulletChart.CALCULATE_ADJUSTED_VALUE_BASED_ON_TARGET(null, null, 10);
            expect(result).toBeNull();
        });

        it("returns null when value is null and percent is not finite", () => {
            const result = BulletChart.CALCULATE_ADJUSTED_VALUE_BASED_ON_TARGET(null, Infinity, 10);
            expect(result).toBeNull();
        });

    });
});
