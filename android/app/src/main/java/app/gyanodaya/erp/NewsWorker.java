package app.gyanodaya.erp;

import android.content.Context;

import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

/** Android runs this now and then, also when the app is closed. */
public class NewsWorker extends Worker {
    public NewsWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        try {
            News.check(getApplicationContext());
        } catch (Exception e) {
            /* no line, or the server did not answer: the next turn asks again */
        }
        return Result.success();
    }
}
