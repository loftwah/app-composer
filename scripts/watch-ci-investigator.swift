import Foundation
import FoundationModels

// The only input is the exact public teaching assertion. No job logs,
// repository text, personal data, tools, credentials or network endpoint.
let schema = try GenerationSchema(root: DynamicGenerationSchema(name: "Finding", properties: [
    .init(name: "fernObserved", schema: .init(type: Int.self)),
    .init(name: "mossObserved", schema: .init(type: Int.self)),
    .init(name: "mossExpected", schema: .init(type: Int.self)),
    .init(name: "fernIfMossFirst", description: "Final Fern count if Moss A arrives first using the same shared set", schema: .init(type: Int.self)),
    .init(name: "mossIfMossFirst", description: "Final Moss count in that same reordered run", schema: .init(type: Int.self)),
    .init(name: "hypothesis", description: "One sentence explaining the missing count using the actual event ID and workspaces.", schema: .init(type: String.self)),
    .init(name: "verify", description: "One concrete test that could disprove the hypothesis, with a predicted result.", schema: .init(type: String.self))
]), dependencies: [])
let assertion = String(decoding: FileHandle.standardInput.readDataToEndOfFile(), as: UTF8.self)
guard assertion == "FAIL Fern: 2 (expected 2) · Moss: 0 (expected 1)" else { exit(2) }
let model = SystemLanguageModel.default
guard model.isAvailable else { exit(3) }
let session = LanguageModelSession(model: model, instructions: """
Evaluate a fictional click-counting test. Record the observed counts and the expected Moss count.
Explain which event could be lost and why. Give a falsifiable test. Use only the supplied evidence.
""")
let reply = try await session.respond(to: """
The public counting exercise sends Fern event A twice, Fern event B, then Moss event A.
Delivery may repeat within a workspace. Each workspace must count each distinct event once.
The current replay keeps one set of event IDs across workspaces and skips a repeated ID. What happens if Moss sends event A first?
\(assertion)
""", schema: schema, options: GenerationOptions(sampling: .greedy, maximumResponseTokens: 210))
let transcript = Array(session.transcript)
let input = try await model.tokenCount(for: transcript.dropLast())
let output = try await model.tokenCount(for: transcript.suffix(1))
guard var record = try JSONSerialization.jsonObject(with: Data(reply.content.jsonString.utf8)) as? [String: Any] else { exit(4) }
record["inputTokens"] = input
record["outputTokens"] = output
FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject: record))
