<?php

namespace Tests\Release;

use App\Release\Release;
use App\Release\ReleaseService;
use Tests\TestCase;

class ReleaseServiceTest extends TestCase
{
    /** @var ReleaseService */
    protected $service;
    
    protected function setUp(): void
    {
        parent::setUp();
        $this->service = app(ReleaseService::class);
    }
    
    public function test_release_cannot_be_published_if_status_is_draft(): void
    {
        $release = $this->createMockRelease(status: Release::STATUS_DRAFT);
        
        $this->expectException(\RuntimeException::class);
        $this->service->publishPublic($release);
    }
    
    public function test_release_cannot_be_published_if_status_is_failed(): void
    {
        $release = $this->createMockRelease(status: Release::STATUS_FAILED);
        
        $this->expectException(\RuntimeException::class);
        $this->service->publishPublic($release);
    }
    
    public function test_release_cannot_be_published_without_qa_pass(): void
    {
        $release = $this->createMockRelease(
            status: Release::STATUS_RELEASED,
            qaPassed: false
        );
        
        $this->expectException(\RuntimeException::class);
        $this->service->publishPublic($release);
    }
    
    public function test_release_can_be_published_if_all_checks_pass(): void
    {
        $release = $this->createMockRelease(
            status: Release::STATUS_RELEASED,
            qaPassed: true
        );
        
        // Mock the checksum verification
        $this->service->shouldReceive('verifyReleaseIntegrity')->andReturnTrue();
        
        $result = $this->service->publishPublic($release);
        
        $this->assertTrue($result);
        $this->assertTrue($release->publicly_published);
    }
    
    public function test_release_integrity_mismatch_blocks_publication(): void
    {
        $release = $this->createMockRelease(
            status: Release::STATUS_RELEASED,
            qaPassed: true
        );
        
        // Simulate checksum mismatch
        $release->checksum = 'invalid_checksum_value';
        
        $this->expectException(\RuntimeException::class);
        $this->service->publishPublic($release);
    }
    
    private function createMockRelease(string $status = Release::STATUS_RELEASED, bool $qaPassed = true): Release
    {
        $release = new Release();
        $release->status = $status;
        $release->qa_passed_at = $qaPassed ? now() : null;
        $release->checksum = 'valid_checksum_sha256';
        $release->version = '1.0.0-test';
        return $release;
    }
}
