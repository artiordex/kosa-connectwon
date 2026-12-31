// Generated from Toolkit packages/node-ts/src/job-metrics.ts sha256=d1f4abb796a861c23a98a197d7b7b0eb8d523c056fa7c28390dccd0d395214ea
/*
파일명: job-metrics.ts
경로: packages/node-ts/src/job-metrics.ts
목적: 앱이 주입한 계량기에 작업 시간과 상태 변경을 기록함
작성자: AI전략팀
작성일: 2026-12-22
수정일: 2026-12-22
*/
type State = 'completed' | 'failed';
type Counter<T> = { inc(labels: T): void };

interface JobMeters {
  register: { metrics(): Promise<string> };
  jobDurationHistogram: { startTimer(labels: {job_type: string}): () => void };
  activeJobsGauge: Counter<{worker_id: string}> & { dec(labels: {worker_id: string}): void };
  jobExecutionCounter: Counter<{job_type: string; status: State}>;
  jobFailureCounter: Counter<{job_type: string; error_type: string}>;
}

/** 앱별 등록기를 분리하고 작업 종료 콜백의 중복 호출을 무시함 */
export function jobMetrics(meters: JobMeters) {
  function recordJobStart(jobType: string, workerId = 'default') {
    const worker = { worker_id: workerId };
    const stop = meters.jobDurationHistogram.startTimer({ job_type: jobType });
    meters.activeJobsGauge.inc(worker);
    let finished = false;
    return (status: State, errorType?: string) => {
      if (finished) return;
      finished = true;
      stop();
      meters.activeJobsGauge.dec(worker);
      meters.jobExecutionCounter.inc({ job_type: jobType, status });
      if (status === 'failed' && errorType) {
        meters.jobFailureCounter.inc({ job_type: jobType, error_type: errorType });
      }
    };
  }

  async function getMetrics(): Promise<string> {
    try {
      return await meters.register.metrics();
    } catch {
      throw new Error('Metrics collection failed');
    }
  }

  return { recordJobStart, getMetrics };
}
