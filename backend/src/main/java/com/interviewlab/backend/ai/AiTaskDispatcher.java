package com.interviewlab.backend.ai;

import com.interviewlab.backend.config.AsyncConfig;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.TaskExecutor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Lance un traitement IA en arrière-plan.
 * Si une transaction est en cours, le traitement ne démarre qu'après sa validation (commit),
 * pour qu'il retrouve bien en base les données qui viennent d'être enregistrées.
 */
@Component
public class AiTaskDispatcher {

    private final TaskExecutor executor;

    public AiTaskDispatcher(@Qualifier(AsyncConfig.AI_EXECUTOR) TaskExecutor executor) {
        this.executor = executor;
    }

    public void dispatch(Runnable task) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    executor.execute(task);
                }
            });
        } else {
            executor.execute(task);
        }
    }
}
