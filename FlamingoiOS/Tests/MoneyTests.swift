import XCTest
@testable import FlamingoiOS

/// Tests de Services/Money.swift — mêmes cas que FlamingoWeb (money.test.ts) et Android (MoneyTest.kt).
final class MoneyTests: XCTestCase {

    // MARK: – dtToMillimes

    func testDtToMillimesFromDouble() {
        XCTAssertEqual(Money.dtToMillimes(1.0), 1000)
        XCTAssertEqual(Money.dtToMillimes(12.345), 12345)
        XCTAssertEqual(Money.dtToMillimes(0.5), 500)
        XCTAssertEqual(Money.dtToMillimes(0.0), 0)
        XCTAssertEqual(Money.dtToMillimes(-10.0), -10000)
        XCTAssertEqual(Money.dtToMillimes(0.1 + 0.2), 300) // pas d'erreur de flottant
        XCTAssertEqual(Money.dtToMillimes(Double.nan), 0)
        XCTAssertEqual(Money.dtToMillimes(Double.infinity), 0)
    }

    func testDtToMillimesFromInt64() {
        XCTAssertEqual(Money.dtToMillimes(Int64(1)), 1000)
        XCTAssertEqual(Money.dtToMillimes(Int64(12)), 12000)
    }

    func testDtToMillimesFromInt() {
        XCTAssertEqual(Money.dtToMillimes(1), 1000)
        XCTAssertEqual(Money.dtToMillimes(12), 12000)
    }

    func testDtToMillimesFromString() {
        XCTAssertEqual(Money.dtToMillimes("12.345"), 12345)
        XCTAssertEqual(Money.dtToMillimes("12,345"), 12345)
        XCTAssertEqual(Money.dtToMillimes(" 0.5 "), 500)
        XCTAssertEqual(Money.dtToMillimes("invalid"), 0)
    }

    // MARK: – millimesToDT

    func testMillimesToDT() {
        XCTAssertEqual(Money.millimesToDT(1000), 1.0, accuracy: 0.0001)
        XCTAssertEqual(Money.millimesToDT(12345), 12.345, accuracy: 0.0001)
        XCTAssertEqual(Money.millimesToDT(500), 0.5, accuracy: 0.0001)
        XCTAssertEqual(Money.millimesToDT(0), 0.0, accuracy: 0.0001)
    }

    func testMillimesToDTWithScale() {
        XCTAssertEqual(Money.millimesToDT(12345, scale: 2), 12.35, accuracy: 0.0001)
        XCTAssertEqual(Money.millimesToDT(12344, scale: 2), 12.34, accuracy: 0.0001)
        XCTAssertEqual(Money.millimesToDT(12500, scale: 0), 13.0, accuracy: 0.0001)
        XCTAssertEqual(Money.millimesToDT(12345, scale: 4), 12.345, accuracy: 0.0001)
    }

    func testRoundTrip() {
        for millimes: Int64 in [0, 1, 999, 1000, 12345, 987_654_321] {
            XCTAssertEqual(Money.dtToMillimes(Money.millimesToDT(millimes)), millimes)
        }
    }

    // MARK: – Formatting

    func testFormatMillimes() {
        let formatted = Money.formatMillimes(12345)
        XCTAssertTrue(formatted.hasPrefix("12,345"), formatted)
        XCTAssertTrue(formatted.hasSuffix("DT"), formatted)
        XCTAssertTrue(Money.formatMillimes(0).hasPrefix("0,000"))
    }

    func testFormatMillimesGrouping() {
        let formatted = Money.formatMillimes(1_234_567)
        XCTAssertTrue(formatted.hasPrefix("1\u{202F}234,567"), formatted)
    }

    func testFormatMillimes2Dec() {
        let formatted = Money.formatMillimes2Dec(12345)
        XCTAssertTrue(formatted.hasPrefix("12,35"), formatted)
        XCTAssertTrue(formatted.hasSuffix("DT"), formatted)
    }

    // MARK: – Arithmetic

    func testAddMillimes() {
        XCTAssertEqual(Money.addMillimes(1000, 2000, 500), 3500)
        XCTAssertEqual(Money.addMillimes(1000, -500), 1000) // montants négatifs ignorés
        XCTAssertEqual(Money.addMillimes(), 0)
    }

    func testMultiplyMillimes() {
        XCTAssertEqual(Money.multiplyMillimes(1000, 2), 2000)
        XCTAssertEqual(Money.multiplyMillimes(500, 3), 1500)
        XCTAssertEqual(Money.multiplyMillimes(1000, 0), 0)
        XCTAssertEqual(Money.multiplyMillimes(1000, -5), 0) // quantité négative → 0
    }

    func testCalculateDiscountAmount() {
        XCTAssertEqual(Money.calculateDiscountAmount(subtotalMillimes: 10000, discountPercent: 10), 1000)
        XCTAssertEqual(Money.calculateDiscountAmount(subtotalMillimes: 10000, discountPercent: 20), 2000)
        XCTAssertEqual(Money.calculateDiscountAmount(subtotalMillimes: 10000, discountPercent: 15), 1500)
        XCTAssertEqual(Money.calculateDiscountAmount(subtotalMillimes: 10000, discountPercent: 5), 500)
        XCTAssertEqual(Money.calculateDiscountAmount(subtotalMillimes: 10000, discountPercent: 0), 0)
        XCTAssertEqual(Money.calculateDiscountAmount(subtotalMillimes: 10000, discountPercent: -5), 0)
        XCTAssertEqual(Money.calculateDiscountAmount(subtotalMillimes: 12345, discountPercent: 15), 1852) // 1851,75 arrondi
    }

    func testApplyDiscount() {
        XCTAssertEqual(Money.applyDiscount(subtotalMillimes: 10000, discountPercent: 10),
                       Money.DiscountResult(discountAmount: 1000, finalTotal: 9000))
        XCTAssertEqual(Money.applyDiscount(subtotalMillimes: 10000, discountPercent: 0),
                       Money.DiscountResult(discountAmount: 0, finalTotal: 10000))
    }

    func testLineTotalMillimes() {
        XCTAssertEqual(Money.lineTotalMillimes(unitPriceMillimes: 1000, quantity: 2), 2000)
        XCTAssertEqual(Money.lineTotalMillimes(unitPriceMillimes: 500, quantity: 3), 1500)
        XCTAssertEqual(Money.lineTotalMillimes(unitPriceMillimes: 1000, quantity: 0), 0)
    }

    func testUnitPriceToMillimes() {
        XCTAssertEqual(Money.unitPriceToMillimes(3.5), 3500)
    }

    func testOrderTotalFromLines() {
        let lines: [(unitPriceMillimes: Int64, quantity: Int)] = [
            (unitPriceMillimes: 1000, quantity: 2),
            (unitPriceMillimes: 500, quantity: 3)
        ]
        XCTAssertEqual(Money.orderTotalFromLines(lines), 3500)
        XCTAssertEqual(Money.orderTotalFromLines([]), 0)
    }

    func testCalculateEntryTotal() {
        XCTAssertEqual(Money.calculateEntryTotal(adults: 2, children: 1, adultPriceMillimes: 1000, childPriceMillimes: 500), 2500)
        XCTAssertEqual(Money.calculateEntryTotal(adults: 1, children: 0, adultPriceMillimes: 1000, childPriceMillimes: 500), 1000)
        XCTAssertEqual(Money.calculateEntryTotal(adults: 0, children: 2, adultPriceMillimes: 1000, childPriceMillimes: 500), 1000)
    }

    func testMillimesEqual() {
        XCTAssertTrue(Money.millimesEqual(1000, 1000))
        XCTAssertTrue(Money.millimesEqual(1000, 1001))
        XCTAssertFalse(Money.millimesEqual(1000, 1002))
        XCTAssertTrue(Money.millimesEqual(1000, 1005, tolerance: 5))
        XCTAssertFalse(Money.millimesEqual(1000, 1006, tolerance: 5))
    }

    // MARK: – Parsing & validation

    func testParseDtString() {
        XCTAssertEqual(Money.parseDtString("12.345"), 12345)
        XCTAssertEqual(Money.parseDtString("12,345"), 12345)
        XCTAssertEqual(Money.parseDtString(" 12.345 DT "), 12345)
        XCTAssertEqual(Money.parseDtString("invalid"), 0)
    }

    func testIsValidDiscountPercent() {
        for percent in [0, 5, 10, 15, 20] {
            XCTAssertTrue(Money.isValidDiscountPercent(percent), "\(percent)")
        }
        for percent in [1, 7, 25, -5] {
            XCTAssertFalse(Money.isValidDiscountPercent(percent), "\(percent)")
        }
    }
}
