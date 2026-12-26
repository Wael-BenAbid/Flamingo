import XCTest
@testable import FlamingoiOS

/// Mêmes cas que FlamingoWeb (daily-revenue.test.ts) et Android (DailyRevenueTest.kt).
final class DailyRevenueTests: XCTestCase {
    private func amount(_ table: String, _ dt: Int) -> DailyRevenue.Amount {
        DailyRevenue.Amount(table: table, millimes: Money.dtToMillimes(dt))
    }

    func testEntryAlreadyInPaidTableIsNotCountedTwice() {
        let result = DailyRevenue.summary(
            paidOrders: [amount("T1", 124), amount("T2", 40)],
            entrySales: [amount(" t2 ", 20)])
        XCTAssertEqual(result.totalM, 164_000)
        XCTAssertEqual(result.separateEntriesM, 0)
    }

    func testEveryPaymentOfTheSameTableCounts() {
        let result = DailyRevenue.summary(
            paidOrders: [amount("T1", 124), amount("T1", 90), amount("T2", 40)],
            entrySales: [])
        XCTAssertEqual(result.totalM, 254_000)
    }

    func testEntryWithoutPaidTableIsAdded() {
        let result = DailyRevenue.summary(
            paidOrders: [amount("T1", 254)],
            entrySales: [amount("T9", 60)])
        XCTAssertEqual(result.tablesM, 254_000)
        XCTAssertEqual(result.separateEntriesM, 60_000)
        XCTAssertEqual(result.totalM, 314_000)
    }

    func testEntryOfACancelledPaymentIsDropped() {
        let result = DailyRevenue.summary(
            paidOrders: [],
            entrySales: [amount("Table 9", 60)],
            voidedTables: ["table 9"])
        XCTAssertEqual(result.totalM, 0)
    }

    func testEmptyDay() {
        XCTAssertEqual(DailyRevenue.summary(paidOrders: [], entrySales: []).totalM, 0)
    }
}
