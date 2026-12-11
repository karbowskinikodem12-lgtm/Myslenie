// swift-tools-version:5.9
// This package exists only to unit-test MINDSTRONG's platform-independent core
// (adaptive engine, calibration, preference learning, analytics, synthesiser) with
// `swift test` on macOS or Linux. The iOS app itself is built from MindStrong.xcodeproj,
// which compiles the very same files from MindStrong/Core.
import PackageDescription

let package = Package(
    name: "MindStrongCore",
    products: [
        .library(name: "MindStrongCore", targets: ["MindStrongCore"])
    ],
    targets: [
        .target(name: "MindStrongCore", path: "MindStrong/Core"),
        .testTarget(name: "MindStrongCoreTests",
                    dependencies: ["MindStrongCore"],
                    path: "Tests/MindStrongCoreTests")
    ]
)
