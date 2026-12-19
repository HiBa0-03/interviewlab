package com.interviewlab.backend.user;

import com.interviewlab.backend.cv.Cv;
import com.interviewlab.backend.cv.CvRepository;
import com.interviewlab.backend.cv.CvStorage;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final CvRepository cvRepository;
    private final CvStorage cvStorage;

    public UserService(UserRepository userRepository, CvRepository cvRepository, CvStorage cvStorage) {
        this.userRepository = userRepository;
        this.cvRepository = cvRepository;
        this.cvStorage = cvStorage;
    }

    /**
     * Suppression définitive du compte (droit à l'effacement) : la base supprime en cascade
     * CV, simulations, questions, réponses, évaluations et rapports ; les fichiers PDF sont effacés du disque.
     */
    @Transactional
    public void deleteAccount(UUID userId) {
        List<String> files = cvRepository.findByUserId(userId).stream().map(Cv::getStoragePath).toList();
        userRepository.findById(userId).ifPresent(userRepository::delete);
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                files.forEach(cvStorage::delete);
            }
        });
    }
}
