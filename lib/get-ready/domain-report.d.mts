// Generated from checked TypeScript; edit the corresponding .mts source. MIT.
export interface DomainReport {
    schema: "app-composer.domain-report";
    version: 1;
    checkedAt: string;
    domain: string;
    zone: {
        state: string;
        issue: string | null;
    };
    nameservers: {
        lookup: string;
        issue: string | null;
        assigned: string[];
        observed: string[];
    };
    dnssec: {
        state: string;
        issue: string | null;
        expected: string | null;
        lookup: string;
        lookupIssue: string | null;
        published: string[];
    };
}
export declare const domainReportLimit = 32768;
export declare function domainName(value: unknown): string;
export declare function dsRecord(value: unknown): string;
export declare function validateDomainReport(input: unknown, now?: number): DomainReport;
export declare function inspectDomainReport(input: unknown, now?: number): {
    report: DomainReport;
    stale: boolean;
    dnsReady: boolean;
    nameserversMatch: boolean;
    dsMatch: boolean;
    next: {
        id: string;
        text: string;
        help: string;
    }[];
};
