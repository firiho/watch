import styles from './movie-card-skeleton.module.css';

const MovieCardSkeleton = () => {
  return (
    <div className={styles.skeleton} aria-hidden="true">
      <div className={styles.poster} />
      <div className={styles.caption} />
    </div>
  );
};

export default MovieCardSkeleton;
